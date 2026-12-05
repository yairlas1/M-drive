import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../lib/firebase';
import firebaseConfig from '../../firebase-applet-config.json';

export interface UploadResult {
  storagePath: string;
  url: string;
  thumbnailUrl: string;
}

const GALLERY_MAX_DIMENSION = 1200;
const GALLERY_MAX_CHARS = 260_000;
const THUMB_MAX_DIMENSION = 680;
const THUMB_MAX_CHARS = 110_000;

let storageAvailableCache: boolean | null = null;

async function isFirebaseStorageAvailable(): Promise<boolean> {
  if (storageAvailableCache !== null) {
    return storageAvailableCache;
  }

  const bucket = firebaseConfig.storageBucket;
  if (!bucket) {
    storageAvailableCache = false;
    return false;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    // 404 means the Storage bucket is not provisioned/enabled on the Firebase project.
    storageAvailableCache = res.status !== 404;
    return storageAvailableCache;
  } catch {
    storageAvailableCache = false;
    return false;
  }
}

export function isValidImageUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000 || /\s/.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function loadImageSource(src: Blob | string): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof src !== 'string' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(src);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = typeof src === 'string' ? src : URL.createObjectURL(src);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 800,
        height: img.naturalHeight || img.height || 600,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => {
          if (typeof src !== 'string') {
            URL.revokeObjectURL(objectUrl);
          }
        },
      });
    };
    img.onerror = () => {
      if (typeof src !== 'string') {
        URL.revokeObjectURL(objectUrl);
      }
      reject(new Error('לא ניתן לקרוא את קובץ התמונה שנבחר.'));
    };
    img.src = objectUrl;
  });
}

async function compressSourceToDataUrl(
  source: Blob | string,
  maxDimension: number,
  maxChars: number
): Promise<string> {
  const loaded = await loadImageSource(source);
  try {
    const scaleSteps = [1, 0.78, 0.62, 0.48];
    const qualitySteps = [0.82, 0.7, 0.58, 0.45];

    const baseRatio = Math.min(1, maxDimension / Math.max(loaded.width, loaded.height));

    for (const scale of scaleSteps) {
      const targetW = Math.max(120, Math.round(loaded.width * baseRatio * scale));
      const targetH = Math.max(90, Math.round(loaded.height * baseRatio * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('הדפדפן אינו תומך בעיבוד תמונות.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      loaded.draw(ctx, targetW, targetH);

      for (const q of qualitySteps) {
        let dataUrl = canvas.toDataURL('image/webp', q);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        if (dataUrl.length <= maxChars) {
          return dataUrl;
        }
        // Also try JPEG if WebP ran larger on specific photos
        const jpegUrl = canvas.toDataURL('image/jpeg', q);
        if (jpegUrl.length <= maxChars) {
          return jpegUrl;
        }
      }
    }

    throw new Error('התמונה גדולה מדי גם לאחר דחיסה. נסה לבחור תמונה אחרת.');
  } finally {
    loaded.cleanup();
  }
}

export async function downscaleDataUrlForThumbnail(sourceUrl: string): Promise<string> {
  if (!sourceUrl.startsWith('data:image/')) {
    return sourceUrl;
  }
  if (sourceUrl.length <= THUMB_MAX_CHARS) {
    return sourceUrl;
  }
  return compressSourceToDataUrl(sourceUrl, THUMB_MAX_DIMENSION, THUMB_MAX_CHARS);
}

export async function prepareLocalVehicleImage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('ניתן להעלות קבצי תמונה בלבד (JPG, PNG, WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('גודל קובץ מקסימלי לבחירה הוא 20MB.');
  }

  onProgress?.(25);
  const galleryDataUrl = await compressSourceToDataUrl(file, GALLERY_MAX_DIMENSION, GALLERY_MAX_CHARS);
  onProgress?.(65);
  const thumbnailUrl =
    galleryDataUrl.length <= THUMB_MAX_CHARS
      ? galleryDataUrl
      : await compressSourceToDataUrl(file, THUMB_MAX_DIMENSION, THUMB_MAX_CHARS);
  onProgress?.(100);

  return {
    storagePath: 'inline_compressed',
    url: galleryDataUrl,
    thumbnailUrl,
  };
}

async function tryFirebaseStorageUpload(
  vehicleId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ storagePath: string; url: string }> {
  storage.maxUploadRetryTime = 4000;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `vehicles/${vehicleId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    const timeout = setTimeout(() => {
      task.cancel();
      reject(new Error('storage/timeout'));
    }, 6000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.min(95, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)));
        }
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
      async () => {
        clearTimeout(timeout);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve({ storagePath, url });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadVehicleImage(
  vehicleId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('ניתן להעלות קבצי תמונה בלבד (JPG, PNG, WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('גודל כל תמונה מוגבל לעד 20MB.');
  }

  onProgress?.(15);

  const storageReady = await isFirebaseStorageAvailable();
  if (storageReady && file.size <= 10 * 1024 * 1024) {
    try {
      const uploaded = await tryFirebaseStorageUpload(vehicleId, file, onProgress);
      onProgress?.(100);
      return {
        storagePath: uploaded.storagePath,
        url: uploaded.url,
        thumbnailUrl: uploaded.url,
      };
    } catch {
      // Fall back smoothly to optimized inline Firestore storage if bucket rules/CORS fail
      storageAvailableCache = false;
    }
  }

  return prepareLocalVehicleImage(file, onProgress);
}

export async function deleteVehicleStorageFile(storagePath: string): Promise<void> {
  if (!storagePath || storagePath === 'inline_compressed' || storagePath === 'external_url') {
    return;
  }
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore if already removed in Storage or Storage not enabled
  }
}

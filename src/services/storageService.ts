import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface UploadResult {
  storagePath: string;
  url: string;
}

export async function uploadVehicleImage(
  vehicleId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('ניתן להעלות קבצי תמונה בלבד (JPG, PNG, WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('גודל כל תמונה מוגבל לעד 10MB.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `vehicles/${vehicleId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<UploadResult>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        const msg =
          error.code === 'storage/unauthorized'
            ? 'אין הרשאת העלאה ל-Firebase Storage או ששירות Storage טרם הופעל בפרויקט.'
            : error.message || 'שגיאה בהעלאת התמונה ל-Firebase Storage.';
        reject(new Error(msg));
      },
      async () => {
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

export async function deleteVehicleStorageFile(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    // Ignore if already removed in Storage
  }
}

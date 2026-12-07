import { auth } from './firebase';
import {
  calculateFinancingEstimateLocally,
  generateCsvLocally,
  lookupPlateDirectly,
  validateLeadLocally,
} from './clientFallbacks';
import type { VehiclePlateLookupResponse } from '../types/mdrive';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function runFallback<T>(endpoint: string, payload: unknown): Promise<T> {
  const body = (payload || {}) as Record<string, unknown>;
  switch (endpoint) {
    case '/api/auth/verify-session':
      return { verified: true } as unknown as T;
    case '/api/validate/lead':
      return validateLeadLocally(body) as unknown as T;
    case '/api/validate/financing-estimate':
      return calculateFinancingEstimateLocally(body) as unknown as T;
    case '/api/reports/export-csv':
      return generateCsvLocally(body) as unknown as T;
    case '/api/vehicles/lookup-plate':
      return (await lookupPlateDirectly(body.plate, 'admin')) as unknown as T;
    case '/api/public/trade-in/lookup-plate':
      return (await lookupPlateDirectly(body.plate, 'trade_in')) as unknown as T;
    default:
      throw new Error('שירות השרת אינו זמין בסביבה סטטית.');
  }
}

export async function apiPost<T>(endpoint: string, payload: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    return runFallback<T>(endpoint, payload);
  }

  const contentType = res.headers.get('content-type') || '';

  if (res.ok) {
    if (contentType.includes('text/csv')) {
      return (await res.text()) as unknown as T;
    }
    if (contentType.includes('application/json')) {
      return (await res.json()) as T;
    }
    // Static SPA host returned HTML 200 instead of API JSON
    return runFallback<T>(endpoint, payload);
  }

  // If the backend does not exist on static hosting (404/405 without JSON API error), fall back cleanly
  if (!contentType.includes('application/json')) {
    return runFallback<T>(endpoint, payload);
  }

  let message = 'אירעה שגיאה בתקשורת מול השרת.';
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) message = data.error;
  } catch {
    // Ignore parse failure
  }
  throw new Error(message);
}

export interface GeneratedVehicleAdResult {
  marketplaceTitle: string;
  marketplaceDescription: string;
  instagramCaption: string;
  facebookPostText: string;
}

export interface MetaStatusResponse {
  configured: boolean;
  connected: boolean;
  pageId: string;
  pageName: string;
  igAccountId: string;
  igUsername: string;
  connectedAt: string;
  oauthRedirectUri: string;
  webhookUrl: string;
  pendingWebhookCount: number;
}

export interface MetaPublishResponse {
  published: boolean;
  postId: string;
  permalink: string;
}

export interface PendingMetaInquiryItem {
  externalRef: string;
  source: 'facebook_marketplace' | 'instagram' | 'facebook';
  fullName: string;
  phone: string;
  message: string;
  senderId?: string;
  receivedAt: string;
}

export interface MetaSyncInquiriesResponse {
  connected: boolean;
  inquiries: PendingMetaInquiryItem[];
}

async function apiStrictRequest<T>(
  method: 'GET' | 'POST',
  endpoint: string,
  payload?: unknown
): Promise<T> {
  const headers = await getAuthHeaders();
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify(payload ?? {}) : undefined,
    });
  } catch {
    throw new Error('לא ניתן להתחבר לשרת. בדוק את החיבור ונסה שוב.');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('פעולה זו זמינה רק כאשר שרת האפליקציה פעיל (לא באירוח סטטי).');
  }

  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || 'אירעה שגיאה בעיבוד הבקשה מול השרת.');
  }
  return data;
}

export async function lookupVehicleByPlate(plate: string): Promise<VehiclePlateLookupResponse> {
  return apiPost<VehiclePlateLookupResponse>('/api/vehicles/lookup-plate', { plate });
}

export async function lookupTradeInVehicleByPlate(plate: string): Promise<VehiclePlateLookupResponse> {
  return apiPost<VehiclePlateLookupResponse>('/api/public/trade-in/lookup-plate', { plate });
}

export async function downloadReportCsv(filename: string, headers: string[], rows: (string | number)[][]): Promise<void> {
  const csvText = await apiPost<string>('/api/reports/export-csv', {
    filename,
    headers,
    rows,
  });
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function generateVehicleAdWithAi(payload: {
  make: string;
  model: string;
  trim?: string;
  year: number;
  price: number;
  mileage: number;
  hand: number;
  engineVolume?: string;
  horsepower?: number;
  transmission?: string;
  fuelType?: string;
  color?: string;
  ownershipType?: string;
  testUntil?: string;
  description?: string;
  tone?: string;
  showroomName?: string;
  phone?: string;
  vehicleUrl?: string;
}): Promise<GeneratedVehicleAdResult> {
  return apiStrictRequest<GeneratedVehicleAdResult>('POST', '/api/ai/generate-vehicle-ad', payload);
}

export async function getMetaStatus(): Promise<MetaStatusResponse> {
  return apiStrictRequest<MetaStatusResponse>('GET', '/api/meta/status');
}

export async function getMetaOAuthUrl(): Promise<{ url: string }> {
  return apiStrictRequest<{ url: string }>('GET', '/api/meta/oauth/url');
}

export async function disconnectMeta(): Promise<{ disconnected: boolean }> {
  return apiStrictRequest<{ disconnected: boolean }>('POST', '/api/meta/disconnect', {});
}

export async function publishMetaPost(payload: {
  target: 'instagram' | 'facebook';
  caption: string;
  imageUrl?: string;
  link?: string;
}): Promise<MetaPublishResponse> {
  return apiStrictRequest<MetaPublishResponse>('POST', '/api/meta/publish', payload);
}

export async function syncMetaInquiries(): Promise<MetaSyncInquiriesResponse> {
  return apiStrictRequest<MetaSyncInquiriesResponse>('POST', '/api/meta/sync-inquiries', {});
}


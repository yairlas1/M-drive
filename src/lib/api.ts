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

import type {
  FuelType,
  OwnershipType,
  TransmissionType,
  VehiclePlateLookupFieldInfo,
  VehiclePlateLookupResponse,
} from '../types/mdrive';
import { isValidIsraeliId } from '../types/mdrive';

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function isValidIsraeliPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(\+972|0)[2-9]\d{7,8}$/.test(cleaned) || /^\+?[0-9]{7,15}$/.test(cleaned);
}

export function validateLeadLocally(body: Record<string, unknown>) {
  const fullName = sanitizeText(body.fullName, 120);
  const phone = sanitizeText(body.phone, 32);
  const email = sanitizeText(body.email, 180);
  const rawNationalId = sanitizeText(body.nationalId, 20).replace(/\D/g, '');
  const message = sanitizeText(body.message, 2000);

  if (fullName.length < 2) {
    throw new Error('נא להזין שם מלא תקין (לפחות 2 תווים).');
  }
  if (!isValidIsraeliPhone(phone)) {
    throw new Error('נא להזין מספר טלפון תקין.');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('כתובת האימייל שהוזנה אינה תקינה.');
  }
  if (rawNationalId && !isValidIsraeliId(rawNationalId)) {
    throw new Error('מספר תעודת הזהות שהוזן אינו תקין (יש להזין 9 ספרות תקינות).');
  }

  return {
    valid: true,
    sanitized: {
      fullName,
      phone,
      email,
      nationalId: rawNationalId ? rawNationalId.padStart(9, '0') : '',
      message,
    },
  };
}

export function calculateFinancingEstimateLocally(body: Record<string, unknown>) {
  const vehiclePrice = Number(body.vehiclePrice);
  const downPayment = Number(body.downPayment || 0);
  const months = Number(body.months);
  const annualRatePercent = Number(body.annualRatePercent ?? 5.9);

  if (!Number.isFinite(vehiclePrice) || vehiclePrice <= 0 || vehiclePrice > 50000000) {
    throw new Error('מחיר הרכב אינו תקין.');
  }
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment >= vehiclePrice) {
    throw new Error('סכום המקדמה חייב להיות קטן ממחיר הרכב.');
  }
  if (!Number.isInteger(months) || months < 6 || months > 120) {
    throw new Error('תקופת המימון חייבת להיות בין 6 ל-120 חודשים.');
  }
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 30) {
    throw new Error('שיעור הריבית אינו תקין.');
  }

  const principal = vehiclePrice - downPayment;
  const monthlyRate = annualRatePercent / 100 / 12;
  let monthlyPayment = 0;

  if (monthlyRate === 0) {
    monthlyPayment = principal / months;
  } else {
    const factor = Math.pow(1 + monthlyRate, months);
    monthlyPayment = (principal * monthlyRate * factor) / (factor - 1);
  }

  const totalRepayment = monthlyPayment * months;
  const totalInterest = totalRepayment - principal;

  return {
    principal: Math.round(principal),
    monthlyPayment: Math.round(monthlyPayment),
    totalRepayment: Math.round(totalRepayment),
    totalInterest: Math.round(totalInterest),
    annualRatePercent,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function generateCsvLocally(body: {
  headers?: unknown;
  rows?: unknown;
}): string {
  const headers = Array.isArray(body.headers) ? body.headers.slice(0, 30) : [];
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];
  if (!headers.length) {
    throw new Error('חסרות כותרות לייצוא הדוח.');
  }
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) =>
    Array.isArray(row) ? row.slice(0, headers.length).map(escapeCsvCell).join(',') : ''
  );
  return '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
}

const DATA_GOV_ENDPOINT = 'https://data.gov.il/api/3/action/datastore_search';
const RESOURCE_ACTIVE_VEHICLES = '053cea08-09bc-40ec-8f7a-156f0677aff3';
const RESOURCE_PERSONAL_IMPORT = '03adc637-b6fe-402b-9937-7c3d3afc9140';
const RESOURCE_OWNERSHIP_HISTORY = 'bb2355dc-9ec7-4f06-9c3f-3344672171da';
const RESOURCE_WLTP_SPECS = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';

type GovRecord = Record<string, unknown>;

async function queryDataGovDirect(
  resourceId: string,
  filters: Record<string, string | number>,
  limit = 10
): Promise<GovRecord[]> {
  const url = new URL(DATA_GOV_ENDPOINT);
  url.searchParams.set('resource_id', resourceId);
  url.searchParams.set('filters', JSON.stringify(filters));
  url.searchParams.set('limit', String(limit));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    const data = (await response.json()) as {
      success?: boolean;
      result?: { records?: GovRecord[] };
    };
    if (!data.success || !Array.isArray(data.result?.records)) {
      return [];
    }
    return data.result.records;
  } finally {
    clearTimeout(timer);
  }
}

function cleanGovString(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim();
}

function formatTokefDate(raw: unknown): string | undefined {
  const str = cleanGovString(raw);
  if (!str) return undefined;
  const match = /^(\d{4})-(\d{2})/.exec(str);
  if (match) return `${match[2]}/${match[1]}`;
  return str;
}

function mapOwnershipType(raw: string): OwnershipType | undefined {
  if (!raw) return undefined;
  if (raw.includes('פרטי')) return 'פרטית';
  if (raw.includes('ליסינג')) return 'ליסינג';
  if (raw.includes('השכר')) return 'השכרה';
  if (raw.includes('חברה')) return 'חברה';
  return undefined;
}

function mapFuelType(rawFuel: string, techHint: string): FuelType | undefined {
  const combined = `${rawFuel} ${techHint}`.trim();
  if (!combined) return undefined;
  if (combined.includes('פלאג') || combined.includes('נטען')) return 'פלאג-אין';
  if (combined.includes('היבריד') || rawFuel.includes('בנזין-חשמל')) return 'היברידי';
  if (rawFuel === 'חשמל' || rawFuel.includes('חשמלי')) return 'חשמלי';
  if (rawFuel.includes('דיזל') || rawFuel.includes('סולר')) return 'דיזל';
  if (rawFuel.includes('בנזין')) return 'בנזין';
  return undefined;
}

function stripCountryFromMake(rawMake: string): string {
  if (!rawMake) return '';
  const suffixes = [
    'גרמניה', 'גרמנ', 'יפן', 'קוריאה', 'סין', 'צרפת', 'איטליה', 'ספרד', 'ספר',
    'רומניה', 'בריטניה', 'ארה"ב', 'ארצות הברית', "צ'כיה", 'שוודיה', 'הודו',
    'טורקיה', 'הונגריה', 'סלובקיה', 'פולין', 'אוסטריה', 'בלגיה', 'מקסיקו', 'תאילנד',
  ];
  let result = rawMake.trim();
  for (const s of suffixes) {
    if (result.endsWith(` ${s}`)) {
      result = result.slice(0, -(s.length + 1)).trim();
      break;
    }
  }
  return result;
}

export async function lookupPlateDirectly(
  rawPlate: unknown,
  mode: 'admin' | 'trade_in'
): Promise<VehiclePlateLookupResponse> {
  const plateStr = typeof rawPlate === 'string' || typeof rawPlate === 'number' ? String(rawPlate) : '';
  const cleanPlate = plateStr.replace(/\D/g, '');
  if (!/^[0-9]{5,8}$/.test(cleanPlate)) {
    throw new Error('נא להזין מספר רכב תקין (5 עד 8 ספרות).');
  }

  const plateNumber = Number(cleanPlate);
  let sourceDataset: 'active' | 'personal_import' = 'active';
  const primaryRecords = await queryDataGovDirect(RESOURCE_ACTIVE_VEHICLES, { mispar_rechev: plateNumber }, 5);
  let primary = primaryRecords.find((r) => Number(r.mispar_rechev) === plateNumber);

  if (!primary) {
    const importRecords = await queryDataGovDirect(RESOURCE_PERSONAL_IMPORT, { mispar_rechev: plateNumber }, 5);
    const importMatch = importRecords.find((r) => Number(r.mispar_rechev) === plateNumber);
    if (importMatch) {
      primary = importMatch;
      sourceDataset = 'personal_import';
    }
  }

  if (!primary) {
    throw new Error('לא נמצא רכב עם מספר רישוי זה במאגר הפעיל של משרד התחבורה. ניתן למלא את הפרטים ידנית.');
  }

  const tozeretCd = Number(primary.tozeret_cd);
  const degemCd = Number(primary.degem_cd);
  const yearNum = Number(primary.shnat_yitzur);
  const primaryDegemNm = cleanGovString(primary.degem_nm);
  const primaryTrim = cleanGovString(primary.ramat_gimur);
  const primaryFuelRaw = cleanGovString(primary.sug_delek_nm);

  const [historySettled, wltpSettled] = await Promise.allSettled([
    queryDataGovDirect(RESOURCE_OWNERSHIP_HISTORY, { mispar_rechev: plateNumber }, 50),
    Number.isFinite(tozeretCd) && Number.isFinite(degemCd) && Number.isFinite(yearNum) && yearNum > 0
      ? queryDataGovDirect(
          RESOURCE_WLTP_SPECS,
          { tozeret_cd: tozeretCd, degem_cd: degemCd, shnat_yitzur: yearNum },
          25
        )
      : Promise.resolve([] as GovRecord[]),
  ]);

  const historyRecords = historySettled.status === 'fulfilled' ? historySettled.value : [];
  const wltpRecords = wltpSettled.status === 'fulfilled' ? wltpSettled.value : [];

  let wltpMatch: GovRecord | undefined;
  if (wltpRecords.length > 0) {
    wltpMatch =
      wltpRecords.find(
        (r) => primaryDegemNm && cleanGovString(r.degem_nm).toUpperCase() === primaryDegemNm.toUpperCase()
      ) ||
      wltpRecords.find(
        (r) =>
          primaryTrim &&
          cleanGovString(r.ramat_gimur).toUpperCase() === primaryTrim.toUpperCase() &&
          (!primaryFuelRaw || cleanGovString(r.delek_nm) === primaryFuelRaw)
      ) ||
      wltpRecords.find((r) => primaryFuelRaw && cleanGovString(r.delek_nm) === primaryFuelRaw) ||
      (wltpRecords.length === 1 ? wltpRecords[0] : undefined);
  }

  const sortedHistory = [...historyRecords].sort(
    (a, b) => Number(a.baalut_dt || 0) - Number(b.baalut_dt || 0)
  );
  const nonDealerHistory = sortedHistory.filter((r) => {
    const b = cleanGovString(r.baalut);
    return Boolean(b) && !b.includes('סוחר');
  });

  const derivedHand = nonDealerHistory.length > 0 ? nonDealerHistory.length : undefined;
  const latestNonDealerOwnership =
    nonDealerHistory.length > 0
      ? cleanGovString(nonDealerHistory[nonDealerHistory.length - 1].baalut)
      : cleanGovString(primary.baalut);

  const rawTozar = wltpMatch ? cleanGovString(wltpMatch.tozar) : '';
  const rawMakeFallback = stripCountryFromMake(cleanGovString(primary.tozeret_nm));
  const make = rawTozar || rawMakeFallback || undefined;

  const model =
    cleanGovString(primary.kinuy_mishari) ||
    cleanGovString(primary.degem_nm).replace(/_/g, ' ').trim() ||
    undefined;
  const trim = primaryTrim || (wltpMatch ? cleanGovString(wltpMatch.ramat_gimur) : '') || undefined;
  const year = Number.isFinite(yearNum) && yearNum >= 1950 ? yearNum : undefined;

  const techHint = wltpMatch ? cleanGovString(wltpMatch.technologiat_hanaa_nm) : '';
  const fuelType = mapFuelType(primaryFuelRaw, techHint);

  let transmission: TransmissionType | undefined;
  if (fuelType === 'חשמלי') {
    transmission = 'חשמלית';
  } else if (wltpMatch && (wltpMatch.automatic_ind === 0 || wltpMatch.automatic_ind === 1)) {
    transmission = wltpMatch.automatic_ind === 1 ? 'אוטומטית' : 'ידנית';
  }

  const rawEngineCc = Number(primary.nefach_manoa ?? wltpMatch?.nefah_manoa ?? 0);
  const engineVolume =
    Number.isFinite(rawEngineCc) && rawEngineCc > 0
      ? `${rawEngineCc.toLocaleString('en-US')} סמ״ק`
      : undefined;

  const rawHp = Number(wltpMatch?.koah_sus ?? 0);
  const horsepower = Number.isFinite(rawHp) && rawHp > 0 ? rawHp : undefined;

  const color = cleanGovString(primary.tzeva_rechev) || undefined;
  const testUntil = formatTokefDate(primary.tokef_dt);
  const ownershipType = mapOwnershipType(latestNonDealerOwnership);
  const firstOnRoad = cleanGovString(primary.moed_aliya_lakvish) || undefined;
  const drivetrain = wltpMatch ? cleanGovString(wltpMatch.hanaa_nm) : undefined;
  const bodyType = wltpMatch ? cleanGovString(wltpMatch.merkav) : undefined;

  const vehicle = {
    licensePlate: cleanPlate,
    make,
    model,
    trim,
    year,
    hand: derivedHand,
    engineVolume,
    horsepower,
    transmission,
    fuelType,
    color,
    testUntil,
    ownershipType,
    firstOnRoad,
    drivetrain: drivetrain && !drivetrain.includes('לא ידוע') ? drivetrain : undefined,
    bodyType: bodyType || undefined,
    isPersonalImport: sourceDataset === 'personal_import',
  };

  const foundFields: VehiclePlateLookupFieldInfo[] = [];
  const missingFields: VehiclePlateLookupFieldInfo[] = [];

  const track = (condition: boolean, info: VehiclePlateLookupFieldInfo) => {
    if (condition) foundFields.push(info);
    else missingFields.push(info);
  };

  track(Boolean(vehicle.make), { key: 'make', label: 'יצרן', section: 'public', required: true });
  track(Boolean(vehicle.model), { key: 'model', label: 'דגם', section: 'public', required: true });
  track(Boolean(vehicle.year), { key: 'year', label: 'שנתון', section: 'public', required: true });
  track(vehicle.hand !== undefined, { key: 'hand', label: 'יד', section: 'public', required: true });

  if (mode === 'admin') {
    track(Boolean(vehicle.fuelType), { key: 'fuelType', label: 'סוג דלק', section: 'public', required: true });
    track(Boolean(vehicle.transmission), { key: 'transmission', label: 'תיבת הילוכים', section: 'public', required: true });
    missingFields.push({ key: 'price', label: 'מחיר תצוגה ללקוח (₪)', section: 'public', required: true });
    missingFields.push({ key: 'mileage', label: 'קילומטראז׳', section: 'public', required: true });
    track(Boolean(vehicle.trim), { key: 'trim', label: 'רמת גימור', section: 'public', required: false });
    if (vehicle.fuelType !== 'חשמלי') {
      track(Boolean(vehicle.engineVolume), { key: 'engineVolume', label: 'נפח מנוע', section: 'public', required: false });
    }
    track(vehicle.horsepower !== undefined, { key: 'horsepower', label: 'כוח סוס', section: 'public', required: false });
    track(Boolean(vehicle.color), { key: 'color', label: 'צבע', section: 'public', required: false });
    track(Boolean(vehicle.testUntil), { key: 'testUntil', label: 'טסט עד', section: 'public', required: false });
    track(Boolean(vehicle.ownershipType), { key: 'ownershipType', label: 'בעלות קודמת', section: 'public', required: false });
    foundFields.push({ key: 'licensePlate', label: 'מספר רישוי', section: 'private', required: false });
    missingFields.push({ key: 'purchasePrice', label: 'מחיר קנייה (₪)', section: 'private', required: false });
  } else {
    track(Boolean(vehicle.trim), { key: 'trim', label: 'רמת גימור', section: 'public', required: false });
    track(Boolean(vehicle.fuelType), { key: 'fuelType', label: 'סוג דלק', section: 'public', required: false });
    track(Boolean(vehicle.transmission), { key: 'transmission', label: 'תיבת הילוכים', section: 'public', required: false });
    track(Boolean(vehicle.color), { key: 'color', label: 'צבע', section: 'public', required: false });
    track(Boolean(vehicle.testUntil), { key: 'testUntil', label: 'טסט עד', section: 'public', required: false });
    missingFields.push({ key: 'mileage', label: 'קילומטראז׳ נוכחי', section: 'public', required: true });
  }

  return {
    found: true,
    sourceDataset,
    vehicle,
    foundFields,
    missingFields,
  };
}

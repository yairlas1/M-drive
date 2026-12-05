import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const rawConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { projectId?: string };
    firebaseProjectId = rawConfig.projectId || '';
  } catch {
    firebaseProjectId = '';
  }
}

if (firebaseProjectId && firebaseProjectId !== 'remixed-project-id') {
  if (!getApps().length) {
    initializeApp({ projectId: firebaseProjectId });
  } else {
    getApp();
  }
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

interface AuthenticatedRequest extends Request {
  verifiedUser?: VerifiedUser;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'lasrisyair@gmail.com';

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function isValidIsraeliPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(\+972|0)[2-9]\d{7,8}$/.test(cleaned) || /^\+?[0-9]{7,15}$/.test(cleaned);
}

function isValidIsraeliId(rawId: string): boolean {
  const cleaned = rawId.replace(/\D/g, '');
  if (!/^\d{5,9}$/.test(cleaned)) return false;
  const padded = cleaned.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let digit = Number(padded[i]) * ((i % 2) + 1);
    if (digit > 9) digit -= 9;
    sum += digit;
  }
  return sum % 10 === 0;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'נדרשת הזדהות במערכת (חסר אסימון אבטחה).' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'אסימון הזדהות לא תקין.' });
      return;
    }

    if (!getApps().length) {
      res.status(503).json({ error: 'שירות האימות של Firebase אינו מוגדר בשרת.' });
      return;
    }

    const decoded = await getAuth().verifyIdToken(token);
    req.verifiedUser = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : '',
    };
    next();
  } catch {
    res.status(401).json({ error: 'אסימון ההזדהות פג תוקף או אינו תקין.' });
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'mdrive-api' });
  });

  // Verify Firebase ID token on server
  app.post('/api/auth/verify-session', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.verifiedUser!;
    const isBootstrappedAdmin = user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL;
    res.json({
      verified: true,
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      isBootstrappedAdmin,
    });
  });

  // Server-side validation and sanitization for public & client inquiries
  app.post('/api/validate/lead', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const fullName = sanitizeText(body.fullName, 120);
    const phone = sanitizeText(body.phone, 32);
    const email = sanitizeText(body.email, 180);
    const rawNationalId = sanitizeText(body.nationalId, 20).replace(/\D/g, '');
    const message = sanitizeText(body.message, 2000);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'נא להזין שם מלא תקין (לפחות 2 תווים).' });
      return;
    }
    if (!isValidIsraeliPhone(phone)) {
      res.status(400).json({ error: 'נא להזין מספר טלפון תקין.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'כתובת האימייל שהוזנה אינה תקינה.' });
      return;
    }
    if (rawNationalId && !isValidIsraeliId(rawNationalId)) {
      res.status(400).json({ error: 'מספר תעודת הזהות שהוזן אינו תקין (יש להזין 9 ספרות תקינות).' });
      return;
    }

    res.json({
      valid: true,
      sanitized: {
        fullName,
        phone,
        email,
        nationalId: rawNationalId ? rawNationalId.padStart(9, '0') : '',
        message,
      },
    });
  });

  // Server-side financing calculation & validation
  app.post('/api/validate/financing-estimate', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const vehiclePrice = Number(body.vehiclePrice);
    const downPayment = Number(body.downPayment || 0);
    const months = Number(body.months);
    const annualRatePercent = Number(body.annualRatePercent ?? 5.9);

    if (!Number.isFinite(vehiclePrice) || vehiclePrice <= 0 || vehiclePrice > 50000000) {
      res.status(400).json({ error: 'מחיר הרכב אינו תקין.' });
      return;
    }
    if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment >= vehiclePrice) {
      res.status(400).json({ error: 'סכום המקדמה חייב להיות קטן ממחיר הרכב.' });
      return;
    }
    if (!Number.isInteger(months) || months < 6 || months > 120) {
      res.status(400).json({ error: 'תקופת המימון חייבת להיות בין 6 ל-120 חודשים.' });
      return;
    }
    if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 30) {
      res.status(400).json({ error: 'שיעור הריבית אינו תקין.' });
      return;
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

    res.json({
      principal: Math.round(principal),
      monthlyPayment: Math.round(monthlyPayment),
      totalRepayment: Math.round(totalRepayment),
      totalInterest: Math.round(totalInterest),
      annualRatePercent,
    });
  });

  // Authenticated CSV export for admin reports (with UTF-8 BOM + formula-injection neutralization)
  app.post('/api/reports/export-csv', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as { filename?: unknown; headers?: unknown; rows?: unknown };
    const filename = sanitizeText(body.filename, 60).replace(/[^a-zA-Z0-9_-]/g, '_') || 'mdrive_report';
    const headers = Array.isArray(body.headers) ? body.headers.slice(0, 30) : [];
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];

    if (!headers.length) {
      res.status(400).json({ error: 'חסרות כותרות לייצוא הדוח.' });
      return;
    }

    const headerLine = headers.map(escapeCsvCell).join(',');
    const bodyLines = rows.map((row) =>
      Array.isArray(row) ? row.slice(0, headers.length).map(escapeCsvCell).join(',') : ''
    );
    const csvContent = '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    res.send(csvContent);
  });

  // Official Israeli Ministry of Transport vehicle lookup (data.gov.il CKAN datastore)
  const DATA_GOV_ENDPOINT = 'https://data.gov.il/api/3/action/datastore_search';
  const RESOURCE_ACTIVE_VEHICLES = '053cea08-09bc-40ec-8f7a-156f0677aff3';
  const RESOURCE_PERSONAL_IMPORT = '03adc637-b6fe-402b-9937-7c3d3afc9140';
  const RESOURCE_OWNERSHIP_HISTORY = 'bb2355dc-9ec7-4f06-9c3f-3344672171da';
  const RESOURCE_WLTP_SPECS = '142afde2-6228-49f9-8a29-9b6c3a0cbe40';

  type GovRecord = Record<string, unknown>;

  async function queryDataGov(resourceId: string, filters: Record<string, string | number>, limit = 10): Promise<GovRecord[]> {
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
    if (match) {
      return `${match[2]}/${match[1]}`;
    }
    return str;
  }

  function mapOwnershipType(raw: string): 'פרטית' | 'ליסינג' | 'השכרה' | 'חברה' | undefined {
    if (!raw) return undefined;
    if (raw.includes('פרטי')) return 'פרטית';
    if (raw.includes('ליסינג')) return 'ליסינג';
    if (raw.includes('השכר')) return 'השכרה';
    if (raw.includes('חברה')) return 'חברה';
    return undefined;
  }

  function mapFuelType(
    rawFuel: string,
    techHint: string
  ): 'בנזין' | 'דיזל' | 'היברידי' | 'פלאג-אין' | 'חשמלי' | undefined {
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
      'רומניה', 'בריטניה', 'ארה"ב', 'ארצות הברית', 'צ\'כיה', 'שוודיה', 'הודו',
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

  type LookupFieldInfo = {
    key: string;
    label: string;
    section: 'public' | 'private';
    required: boolean;
  };

  async function performGovPlateLookup(cleanPlate: string, mode: 'admin' | 'trade_in') {
    const plateNumber = Number(cleanPlate);
    let sourceDataset: 'active' | 'personal_import' = 'active';
    const primaryRecords = await queryDataGov(RESOURCE_ACTIVE_VEHICLES, { mispar_rechev: plateNumber }, 5);
    let primary = primaryRecords.find((r) => Number(r.mispar_rechev) === plateNumber);

    if (!primary) {
      const importRecords = await queryDataGov(RESOURCE_PERSONAL_IMPORT, { mispar_rechev: plateNumber }, 5);
      const importMatch = importRecords.find((r) => Number(r.mispar_rechev) === plateNumber);
      if (importMatch) {
        primary = importMatch;
        sourceDataset = 'personal_import';
      }
    }

    if (!primary) {
      return null;
    }

    const tozeretCd = Number(primary.tozeret_cd);
    const degemCd = Number(primary.degem_cd);
    const yearNum = Number(primary.shnat_yitzur);
    const primaryDegemNm = cleanGovString(primary.degem_nm);
    const primaryTrim = cleanGovString(primary.ramat_gimur);
    const primaryFuelRaw = cleanGovString(primary.sug_delek_nm);

    const [historySettled, wltpSettled] = await Promise.allSettled([
      queryDataGov(RESOURCE_OWNERSHIP_HISTORY, { mispar_rechev: plateNumber }, 50),
      Number.isFinite(tozeretCd) && Number.isFinite(degemCd) && Number.isFinite(yearNum) && yearNum > 0
        ? queryDataGov(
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

    let transmission: 'אוטומטית' | 'ידנית' | 'רובוטית' | 'חשמלית' | undefined;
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

    const foundFields: LookupFieldInfo[] = [];
    const missingFields: LookupFieldInfo[] = [];

    const track = (condition: boolean, info: LookupFieldInfo) => {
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

  // Sliding-window IP rate limiter for public Trade-In plate lookup (20 requests / minute)
  const publicLookupHits = new Map<string, number[]>();
  function checkPublicLookupRateLimit(ip: string): boolean {
    const now = Date.now();
    const windowMs = 60_000;
    const recent = (publicLookupHits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 20) {
      publicLookupHits.set(ip, recent);
      return false;
    }
    recent.push(now);
    publicLookupHits.set(ip, recent);
    if (publicLookupHits.size > 5000) {
      for (const [k, list] of publicLookupHits.entries()) {
        if (!list.some((ts) => now - ts < windowMs)) publicLookupHits.delete(k);
      }
    }
    return true;
  }

  app.post('/api/vehicles/lookup-plate', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as { plate?: unknown };
    const rawPlate = typeof body.plate === 'string' || typeof body.plate === 'number' ? String(body.plate) : '';
    const cleanPlate = rawPlate.replace(/\D/g, '');

    if (!/^[0-9]{5,8}$/.test(cleanPlate)) {
      res.status(400).json({ error: 'נא להזין מספר רכב תקין (5 עד 8 ספרות).' });
      return;
    }

    try {
      const result = await performGovPlateLookup(cleanPlate, 'admin');
      if (!result) {
        res.status(404).json({
          error: 'לא נמצא רכב עם מספר רישוי זה במאגר הפעיל של משרד התחבורה. ניתן למלא את הפרטים ידנית.',
        });
        return;
      }
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('AbortError') || msg.includes('aborted')) {
        res.status(504).json({ error: 'הפנייה למאגר משרד התחבורה ארכה יותר מדי זמן. נסו שוב בעוד רגע.' });
        return;
      }
      res.status(502).json({ error: 'לא ניתן להתחבר כרגע למאגר משרד התחבורה. ניתן לנסות שוב או להזין ידנית.' });
    }
  });

  app.post('/api/public/trade-in/lookup-plate', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkPublicLookupRateLimit(clientIp)) {
      res.status(429).json({ error: 'בוצעו יותר מדי חיפושים בדקה האחרונה. נסו שוב בעוד מספר שניות.' });
      return;
    }

    const body = req.body as { plate?: unknown };
    const rawPlate = typeof body.plate === 'string' || typeof body.plate === 'number' ? String(body.plate) : '';
    const cleanPlate = rawPlate.replace(/\D/g, '');

    if (!/^[0-9]{5,8}$/.test(cleanPlate)) {
      res.status(400).json({ error: 'נא להזין מספר רכב תקין (5 עד 8 ספרות).' });
      return;
    }

    try {
      const result = await performGovPlateLookup(cleanPlate, 'trade_in');
      if (!result) {
        res.status(404).json({
          error: 'לא נמצא רכב עם מספר רישוי זה במאגר משרד התחבורה. ניתן למלא את פרטי הרכב ידנית.',
        });
        return;
      }
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('AbortError') || msg.includes('aborted')) {
        res.status(504).json({ error: 'הפנייה למאגר משרד התחבורה ארכה יותר מדי זמן. נסו שוב בעוד רגע.' });
        return;
      }
      res.status(502).json({ error: 'לא ניתן להתחבר כרגע למאגר משרד התחבורה. ניתן למלא את הפרטים ידנית.' });
    }
  });


  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`M DRIVE server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start M DRIVE server:', err);
  process.exit(1);
});

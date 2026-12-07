import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
let firebaseApiKey = '';
let firestoreDatabaseId = '(default)';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const rawConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
      projectId?: string;
      apiKey?: string;
      firestoreDatabaseId?: string;
    };
    firebaseProjectId = rawConfig.projectId || '';
    firebaseApiKey = rawConfig.apiKey || '';
    firestoreDatabaseId = rawConfig.firestoreDatabaseId || '(default)';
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
  app.use(
    express.json({
      limit: '2mb',
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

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

  // ---------------------------------------------------------
  // AI Vehicle Ad Generator (Gemini 4 Hydrogen — Server Side Only)
  // ---------------------------------------------------------
  app.post('/api/ai/generate-vehicle-ad', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'מפתח Gemini AI אינו מוגדר בשרת. הגדר את המפתח ב-Settings > Secrets כדי להפעיל יצירת מודעות AI.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const make = sanitizeText(body.make, 60);
    const model = sanitizeText(body.model, 80);
    const trim = sanitizeText(body.trim, 80);
    const year = Number(body.year || 0);
    const price = Number(body.price || 0);
    const mileage = Number(body.mileage || 0);
    const hand = Number(body.hand || 0);
    const engineVolume = sanitizeText(body.engineVolume, 40);
    const horsepower = body.horsepower ? Number(body.horsepower) : undefined;
    const transmission = sanitizeText(body.transmission, 40);
    const fuelType = sanitizeText(body.fuelType, 40);
    const color = sanitizeText(body.color, 40);
    const ownershipType = sanitizeText(body.ownershipType, 40);
    const testUntil = sanitizeText(body.testUntil, 20);
    const description = sanitizeText(body.description, 1500);
    const tone = sanitizeText(body.tone, 60) || 'מקצועי, יוקרתי ומניע לפעולה';
    const showroomName = sanitizeText(body.showroomName, 120) || 'M DRIVE';
    const phone = sanitizeText(body.phone, 32);
    const vehicleUrl = sanitizeText(body.vehicleUrl, 400);

    if (!make || !model || !year) {
      res.status(400).json({ error: 'חסרים פרטי רכב בסיסיים ליצירת מודעה (יצרן, דגם ושנתון).' });
      return;
    }

    const vehicleContext = [
      `יצרן ודגם: ${make} ${model}${trim ? ` ${trim}` : ''}`,
      `שנתון: ${year}`,
      `מחיר: ₪${price.toLocaleString('he-IL')}`,
      `קילומטראז׳: ${mileage.toLocaleString('he-IL')} ק״מ`,
      `יד: ${hand}`,
      `תיבת הילוכים: ${transmission || 'אוטומטית'}`,
      `סוג דלק: ${fuelType || 'בנזין'}`,
      engineVolume ? `נפח מנוע: ${engineVolume}` : '',
      horsepower ? `הספק: ${horsepower} כ״ס` : '',
      color ? `צבע: ${color}` : '',
      ownershipType ? `בעלות קודמת: ${ownershipType}` : '',
      testUntil ? `טסט עד: ${testUntil}` : '',
      description ? `תוספות ומפרט נוסף: ${description}` : '',
      `שם האולם: ${showroomName}`,
      phone ? `טלפון ליצירת קשר: ${phone}` : '',
      vehicleUrl ? `קישור לצפייה ברכב והשארת פרטים באתר: ${vehicleUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `כתוב סט מודעות מכירה בעברית עבור הרכב הבא בסגנון: ${tone}.\n\nנתוני הרכב:\n${vehicleContext}\n\nדגשים:\n1. כתוב בעברית טבעית, אמינה ומשכנעת של סוכנות רכבי איכות בישראל.\n2. הדגש שקיפות מלאה, בדיקת מכון, אפשרות מימון בתנאים נוחים וטרייד-אין מהיר.\n3. כלול את הקישור לרכב באתר (אם סופק) ואת הטלפון בצורה ברורה כדי שפניות יזרמו גם לאתר וגם בהודעות.\n4. אל תמציא נתונים שלא מופיעים במפרט.`,
        config: {
          systemInstruction:
            'אתה קופירייטר בכיר המתמחה בשיווק רכבים ברשתות חברתיות וב-Facebook Marketplace בישראל. החזר JSON תקין בלבד התואם לסכימה.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              marketplaceTitle: {
                type: Type.STRING,
                description: 'כותרת ממוקדת ומושכת ל-Facebook Marketplace (עד 80 תווים).',
              },
              marketplaceDescription: {
                type: Type.STRING,
                description: 'תיאור מלא ומסודר ל-Facebook Marketplace עם שורות מסודרות, יתרונות, מימון, טרייד-אין וקריאה לפעולה.',
              },
              instagramCaption: {
                type: Type.STRING,
                description: 'כיתוב ממיר לפוסט/רילס באינסטגרם כולל פתיח חזק, בולטים קצרים, קריאה להודעה בפרטי והאשטאגים רלוונטיים בעברית ובאנגלית.',
              },
              facebookPostText: {
                type: Type.STRING,
                description: 'נוסח פוסט לעמוד פייסבוק עסקי עם קישור ישיר לעמוד הרכב באתר.',
              },
            },
            required: ['marketplaceTitle', 'marketplaceDescription', 'instagramCaption', 'facebookPostText'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        marketplaceTitle?: string;
        marketplaceDescription?: string;
        instagramCaption?: string;
        facebookPostText?: string;
      };

      res.json({
        marketplaceTitle: parsed.marketplaceTitle || `${make} ${model} ${year}`,
        marketplaceDescription: parsed.marketplaceDescription || '',
        instagramCaption: parsed.instagramCaption || '',
        facebookPostText: parsed.facebookPostText || '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בחיבור לשירות Gemini AI.';
      res.status(502).json({ error: `לא ניתן היה ליצור את ניסוח המודעה כרגע: ${msg}` });
    }
  });

  // ---------------------------------------------------------
  // Meta (Facebook Marketplace / Page & Instagram Business) Integration
  // ---------------------------------------------------------
  interface MetaConnectionSession {
    uid: string;
    pageId: string;
    pageName: string;
    pageAccessToken: string;
    igAccountId?: string;
    igUsername?: string;
    connectedAt: string;
  }

  interface PendingMetaInquiry {
    externalRef: string;
    source: 'facebook_marketplace' | 'instagram' | 'facebook';
    fullName: string;
    phone: string;
    message: string;
    senderId?: string;
    receivedAt: string;
  }

  const metaOauthStates = new Map<string, { uid: string; redirectUri: string; expiresAt: number }>();
  const metaConnectionsByUid = new Map<string, MetaConnectionSession>();
  const temporaryMediaBuffers = new Map<string, { buffer: Buffer; mimeType: string; expiresAt: number }>();
  const pendingWebhookInquiries: PendingMetaInquiry[] = [];
  const seenWebhookRefs = new Set<string>();

  function getBaseAppUrl(req: Request): string {
    const envUrl = process.env.APP_URL?.trim().replace(/\/$/, '');
    if (envUrl && envUrl !== 'MY_APP_URL') {
      return envUrl;
    }
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
    return `${proto}://${host}`;
  }

  function queueMetaInquiry(item: PendingMetaInquiry) {
    if (seenWebhookRefs.has(item.externalRef)) return;
    seenWebhookRefs.add(item.externalRef);
    pendingWebhookInquiries.unshift(item);
    if (pendingWebhookInquiries.length > 500) {
      pendingWebhookInquiries.pop();
    }
  }

  // Short-lived media proxy so inline/compressed vehicle images can be published via Instagram Graph API
  app.get('/api/meta/media/:mediaToken', (req: Request, res: Response) => {
    const mediaToken = sanitizeText(req.params.mediaToken, 64);
    const entry = temporaryMediaBuffers.get(mediaToken);
    if (!entry || entry.expiresAt < Date.now()) {
      temporaryMediaBuffers.delete(mediaToken);
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(entry.buffer);
  });

  app.get('/api/meta/status', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const uid = req.verifiedUser!.uid;
    const baseUrl = getBaseAppUrl(req);
    const session = metaConnectionsByUid.get(uid);
    const configured = Boolean(process.env.META_APP_ID?.trim() && process.env.META_APP_SECRET?.trim());

    res.json({
      configured,
      connected: Boolean(session),
      pageId: session?.pageId || '',
      pageName: session?.pageName || '',
      igAccountId: session?.igAccountId || '',
      igUsername: session?.igUsername || '',
      connectedAt: session?.connectedAt || '',
      oauthRedirectUri: `${baseUrl}/api/meta/oauth/callback`,
      webhookUrl: `${baseUrl}/api/webhooks/meta`,
      pendingWebhookCount: pendingWebhookInquiries.length,
    });
  });

  app.get('/api/meta/oauth/url', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const appId = process.env.META_APP_ID?.trim();
    const appSecret = process.env.META_APP_SECRET?.trim();
    const baseUrl = getBaseAppUrl(req);
    const redirectUri = `${baseUrl}/api/meta/oauth/callback`;

    if (!appId || !appSecret) {
      res.status(400).json({
        error: 'מפתחות Meta App (META_APP_ID ו-META_APP_SECRET) טרם הוגדרו בשרת.',
        oauthRedirectUri: redirectUri,
        webhookUrl: `${baseUrl}/api/webhooks/meta`,
      });
      return;
    }

    const state = crypto.randomBytes(24).toString('hex');
    metaOauthStates.set(state, {
      uid: req.verifiedUser!.uid,
      redirectUri,
      expiresAt: Date.now() + 10 * 60_000,
    });

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      scope: [
        'pages_show_list',
        'pages_read_engagement',
        'pages_manage_posts',
        'pages_messaging',
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_messages',
        'leads_retrieval',
      ].join(','),
    });

    res.json({ url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}` });
  });

  async function handleMetaOAuthCallback(req: Request, res: Response): Promise<void> {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const errReason = typeof req.query.error_description === 'string' ? req.query.error_description : '';

    const stateEntry = metaOauthStates.get(state);
    metaOauthStates.delete(state);

    if (errReason || !code || !stateEntry || stateEntry.expiresAt < Date.now()) {
      res.status(400).send(`
        <html dir="rtl">
          <body style="font-family:sans-serif;padding:24px;">
            <p>החיבור ל-Meta בוטל או פג תוקף. ניתן לסגור חלון זה ולנסות שוב.</p>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'META_OAUTH_ERROR', error: 'החיבור בוטל או פג תוקף.' }, '*');
                setTimeout(() => window.close(), 1200);
              }
            </script>
          </body>
        </html>
      `);
      return;
    }

    const appId = process.env.META_APP_ID?.trim() || '';
    const appSecret = process.env.META_APP_SECRET?.trim() || '';

    try {
      const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
      tokenUrl.searchParams.set('client_id', appId);
      tokenUrl.searchParams.set('redirect_uri', stateEntry.redirectUri);
      tokenUrl.searchParams.set('client_secret', appSecret);
      tokenUrl.searchParams.set('code', code);

      const tokenRes = await fetch(tokenUrl.toString());
      const tokenJson = (await tokenRes.json()) as { access_token?: string; error?: { message?: string } };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error?.message || 'Token exchange failed');
      }

      const accountsUrl = new URL('https://graph.facebook.com/v21.0/me/accounts');
      accountsUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account{id,username}');
      accountsUrl.searchParams.set('access_token', tokenJson.access_token);

      const pagesRes = await fetch(accountsUrl.toString());
      const pagesJson = (await pagesRes.json()) as {
        data?: Array<{
          id: string;
          name: string;
          access_token: string;
          instagram_business_account?: { id: string; username?: string };
        }>;
      };

      const firstPage = pagesJson.data?.find((p) => p.instagram_business_account) || pagesJson.data?.[0];
      if (!firstPage) {
        throw new Error('לא נמצא עמוד פייסבוק עסקי מקושר לחשבון זה.');
      }

      const session: MetaConnectionSession = {
        uid: stateEntry.uid,
        pageId: firstPage.id,
        pageName: firstPage.name,
        pageAccessToken: firstPage.access_token,
        igAccountId: firstPage.instagram_business_account?.id,
        igUsername: firstPage.instagram_business_account?.username,
        connectedAt: new Date().toISOString(),
      };
      metaConnectionsByUid.set(stateEntry.uid, session);

      const safePayload = JSON.stringify({
        type: 'META_OAUTH_SUCCESS',
        pageId: session.pageId,
        pageName: session.pageName,
        igAccountId: session.igAccountId || '',
        igUsername: session.igUsername || '',
      });

      res.send(`
        <html dir="rtl">
          <body style="font-family:sans-serif;padding:24px;">
            <p>החשבון חובר בהצלחה! חלון זה ייסגר מיד.</p>
            <script>
              if (window.opener) {
                window.opener.postMessage(${safePayload}, '*');
                window.close();
              } else {
                window.location.href = '/admin/publications';
              }
            </script>
          </body>
        </html>
      `);
    } catch (err) {
      const safeErr = JSON.stringify({
        type: 'META_OAUTH_ERROR',
        error: err instanceof Error ? err.message : 'שגיאה בחיבור Meta',
      });
      res.status(500).send(`
        <html dir="rtl">
          <body style="font-family:sans-serif;padding:24px;">
            <p>שגיאה בחיבור לחשבון Meta.</p>
            <script>
              if (window.opener) {
                window.opener.postMessage(${safeErr}, '*');
                setTimeout(() => window.close(), 1500);
              }
            </script>
          </body>
        </html>
      `);
    }
  }

  app.get(['/api/meta/oauth/callback', '/api/meta/oauth/callback/'], (req: Request, res: Response) => {
    void handleMetaOAuthCallback(req, res);
  });

  app.post('/api/meta/disconnect', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    metaConnectionsByUid.delete(req.verifiedUser!.uid);
    res.json({ disconnected: true });
  });

  app.post('/api/meta/publish', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.verifiedUser!.uid;
    const session = metaConnectionsByUid.get(uid);
    if (!session) {
      res.status(400).json({ error: 'חשבון Facebook / Instagram אינו מחובר כרגע בשרת.' });
      return;
    }

    const body = req.body as {
      target?: unknown;
      caption?: unknown;
      imageUrl?: unknown;
      link?: unknown;
    };
    const target = body.target === 'instagram' ? 'instagram' : 'facebook';
    const caption = sanitizeText(body.caption, 2200);
    const rawImageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const link = sanitizeText(body.link, 500);

    if (!caption) {
      res.status(400).json({ error: 'נדרש טקסט למודעה.' });
      return;
    }

    let publicImageUrl = '';
    if (rawImageUrl.startsWith('https://')) {
      publicImageUrl = rawImageUrl;
    } else if (rawImageUrl.startsWith('data:image/')) {
      const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawImageUrl);
      if (match) {
        const token = crypto.randomBytes(16).toString('hex');
        temporaryMediaBuffers.set(token, {
          mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
          buffer: Buffer.from(match[2], 'base64'),
          expiresAt: Date.now() + 180_000,
        });
        publicImageUrl = `${getBaseAppUrl(req)}/api/meta/media/${token}`;
      }
    }

    try {
      if (target === 'instagram') {
        if (!session.igAccountId) {
          res.status(400).json({ error: 'לא נמצא חשבון Instagram Business מקושר לעמוד הפייסבוק.' });
          return;
        }
        if (!publicImageUrl) {
          res.status(400).json({ error: 'פרסום לאינסטגרם דורש שלרכב תהיה תמונה.' });
          return;
        }

        const createRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(session.igAccountId)}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_url: publicImageUrl,
            caption,
            access_token: session.pageAccessToken,
          }),
        });
        const createData = (await createRes.json()) as { id?: string; error?: { message?: string } };
        if (!createRes.ok || !createData.id) {
          throw new Error(createData.error?.message || 'Instagram media container error');
        }

        const publishRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(session.igAccountId)}/media_publish`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              creation_id: createData.id,
              access_token: session.pageAccessToken,
            }),
          }
        );
        const publishData = (await publishRes.json()) as { id?: string; error?: { message?: string } };
        if (!publishRes.ok || !publishData.id) {
          throw new Error(publishData.error?.message || 'Instagram publish error');
        }

        res.json({
          published: true,
          postId: publishData.id,
          permalink: `https://www.instagram.com/${session.igUsername || ''}`,
        });
        return;
      }

      // Facebook Page post (supports photo post or link post)
      const fbEndpoint = publicImageUrl
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(session.pageId)}/photos`
        : `https://graph.facebook.com/v21.0/${encodeURIComponent(session.pageId)}/feed`;
      const fbBody: Record<string, string> = {
        access_token: session.pageAccessToken,
      };
      if (publicImageUrl) {
        fbBody.url = publicImageUrl;
        fbBody.caption = link ? `${caption}\n\n${link}` : caption;
      } else {
        fbBody.message = caption;
        if (link) fbBody.link = link;
      }

      const fbRes = await fetch(fbEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fbBody),
      });
      const fbData = (await fbRes.json()) as { id?: string; post_id?: string; error?: { message?: string } };
      if (!fbRes.ok || (!fbData.id && !fbData.post_id)) {
        throw new Error(fbData.error?.message || 'Facebook publish error');
      }

      res.json({
        published: true,
        postId: fbData.post_id || fbData.id,
        permalink: `https://www.facebook.com/${fbData.post_id || fbData.id}`,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'שגיאה בפרסום דרך Meta API.',
      });
    }
  });

  // Meta Webhook Verification & Live DM / Marketplace / Leadgen Listener
  app.get('/api/webhooks/meta', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();

    if (mode === 'subscribe' && expectedToken && token === expectedToken && typeof challenge === 'string') {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  app.post('/api/webhooks/meta', (req: Request & { rawBody?: Buffer }, res: Response) => {
    const appSecret = process.env.META_APP_SECRET?.trim();
    if (appSecret) {
      const signature = req.headers['x-hub-signature-256'];
      if (typeof signature !== 'string' || !req.rawBody) {
        res.sendStatus(403);
        return;
      }
      const expectedSig = 'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.sendStatus(403);
        return;
      }
    }

    const payload = req.body as {
      object?: string;
      entry?: Array<{
        id?: string;
        time?: number;
        messaging?: Array<{
          sender?: { id?: string };
          message?: { mid?: string; text?: string };
          referral?: { source?: string; ad_id?: string };
          timestamp?: number;
        }>;
        changes?: Array<{
          field?: string;
          value?: {
            leadgen_id?: string;
            form_id?: string;
            from?: { id?: string; username?: string; name?: string };
            text?: string;
            item?: string;
          };
        }>;
      }>;
    };

    const isInstagram = payload.object === 'instagram';
    for (const entry of payload.entry || []) {
      for (const msg of entry.messaging || []) {
        const text = sanitizeText(msg.message?.text, 1500);
        const senderId = sanitizeText(msg.sender?.id, 80);
        if (!text || !senderId || senderId === entry.id) continue;
        const source: PendingMetaInquiry['source'] = isInstagram
          ? 'instagram'
          : msg.referral?.source === 'MARKETPLACE' || text.includes('זמין')
            ? 'facebook_marketplace'
            : 'facebook';
        const refId = `wh_${msg.message?.mid || `${senderId}_${msg.timestamp || Date.now()}`}`;
        queueMetaInquiry({
          externalRef: refId,
          source,
          fullName: source === 'instagram' ? `פנייה מאינסטגרם (${senderId.slice(-4)})` : `פנייה ממרקטפלייס (${senderId.slice(-4)})`,
          phone: 'בהודעה',
          message: text,
          senderId,
          receivedAt: new Date(msg.timestamp || Date.now()).toISOString(),
        });
      }

      for (const chg of entry.changes || []) {
        if (chg.field === 'leadgen' && chg.value?.leadgen_id) {
          queueMetaInquiry({
            externalRef: `leadgen_${chg.value.leadgen_id}`,
            source: 'facebook',
            fullName: 'ליד מקמפיין פייסבוק / אינסטגרם',
            phone: 'סונכרן מטופס Meta',
            message: `קוד ליד: ${chg.value.leadgen_id}`,
            receivedAt: new Date().toISOString(),
          });
        } else if (chg.field === 'comments' && chg.value?.text) {
          const fromName = sanitizeText(chg.value.from?.username || chg.value.from?.name, 80) || 'מגיב ברשת';
          queueMetaInquiry({
            externalRef: `cmt_${entry.time || Date.now()}_${chg.value.from?.id || 'u'}`,
            source: isInstagram ? 'instagram' : 'facebook',
            fullName: fromName,
            phone: 'תגובה בפוסט',
            message: sanitizeText(chg.value.text, 1500),
            receivedAt: new Date().toISOString(),
          });
        }
      }
    }

    res.status(200).send('EVENT_RECEIVED');
  });

  app.post('/api/meta/sync-inquiries', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.verifiedUser!.uid;
    const session = metaConnectionsByUid.get(uid);
    const collected: PendingMetaInquiry[] = [];

    // Drain webhook buffer
    while (pendingWebhookInquiries.length > 0 && collected.length < 50) {
      const item = pendingWebhookInquiries.shift();
      if (item) collected.push(item);
    }

    // Also pull recent Messenger / Marketplace & Instagram DM threads if Meta Page is connected
    if (session) {
      const platforms: Array<{ platform: 'messenger' | 'instagram'; defaultSource: PendingMetaInquiry['source'] }> = [
        { platform: 'messenger', defaultSource: 'facebook_marketplace' },
        ...(session.igAccountId ? [{ platform: 'instagram' as const, defaultSource: 'instagram' as const }] : []),
      ];

      for (const p of platforms) {
        try {
          const url = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(session.pageId)}/conversations`);
          url.searchParams.set('platform', p.platform);
          url.searchParams.set('fields', 'participants,messages.limit(3){id,message,from,created_time}');
          url.searchParams.set('limit', '15');
          url.searchParams.set('access_token', session.pageAccessToken);

          const convRes = await fetch(url.toString());
          if (!convRes.ok) continue;
          const convJson = (await convRes.json()) as {
            data?: Array<{
              id: string;
              participants?: { data?: Array<{ id: string; name?: string; username?: string }> };
              messages?: {
                data?: Array<{
                  id: string;
                  message?: string;
                  from?: { id: string; name?: string; username?: string };
                  created_time?: string;
                }>;
              };
            }>;
          };

          for (const thread of convJson.data || []) {
            const customerMsgs = (thread.messages?.data || []).filter(
              (m) => m.from?.id && m.from.id !== session.pageId && m.from.id !== session.igAccountId && m.message
            );
            const latest = customerMsgs[0];
            if (!latest || !latest.message) continue;

            const senderName =
              sanitizeText(latest.from?.name || latest.from?.username, 120) ||
              (p.defaultSource === 'instagram' ? 'לקוח אינסטגרם' : 'לקוח מרקטפלייס');
            collected.push({
              externalRef: `meta_msg_${latest.id}`,
              source: p.defaultSource,
              fullName: senderName.length >= 2 ? senderName : `${senderName} (Meta)`,
              phone: 'הודעה פרטית',
              message: sanitizeText(latest.message, 1800),
              senderId: latest.from?.id,
              receivedAt: latest.created_time || new Date().toISOString(),
            });
          }
        } catch {
          // Skip platform failure silently and continue with remaining sources
        }
      }
    }

    res.json({
      connected: Boolean(session),
      inquiries: collected,
    });
  });

  // ---------------------------------------------------------
  // M DRIVE Marketplace Auto-Fill Chrome Extension (.zip)
  // ---------------------------------------------------------
  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function createZipBuffer(files: Array<{ name: string; content: string }>): Buffer {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const file of files) {
      const nameBuf = Buffer.from(file.name, 'utf-8');
      const dataBuf = Buffer.from(file.content, 'utf-8');
      const crc = crc32(dataBuf);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0); // local file header sig
      localHeader.writeUInt16LE(20, 4); // version needed
      localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
      localHeader.writeUInt16LE(0, 8); // store (no compression)
      localHeader.writeUInt16LE(0, 10); // mod time
      localHeader.writeUInt16LE(0x5421, 12); // mod date
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(dataBuf.length, 18);
      localHeader.writeUInt32LE(dataBuf.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuf, dataBuf);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0); // central dir sig
      centralHeader.writeUInt16LE(20, 4); // version made by
      centralHeader.writeUInt16LE(20, 6); // version needed
      centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
      centralHeader.writeUInt16LE(0, 10); // store
      centralHeader.writeUInt16LE(0, 12);
      centralHeader.writeUInt16LE(0x5421, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(dataBuf.length, 20);
      centralHeader.writeUInt32LE(dataBuf.length, 24);
      centralHeader.writeUInt16LE(nameBuf.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(0, 38);
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuf);
      offset += localHeader.length + nameBuf.length + dataBuf.length;
    }

    const centralDirBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDirBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDirBuf, eocd]);
  }

  app.get('/api/marketplace-extension.zip', (_req: Request, res: Response) => {
    const manifestJson = JSON.stringify(
      {
        manifest_version: 3,
        name: 'M DRIVE Marketplace Auto-Fill',
        version: '1.0.0',
        description: 'מילוי אוטומטי של פרטי רכב ותיאור AI ישירות בטופס יצירת מודעה ב-Facebook Marketplace.',
        permissions: ['storage'],
        host_permissions: [
          'https://www.facebook.com/*',
          'https://*.run.app/*',
          'https://*.vercel.app/*',
          'http://localhost/*',
        ],
        content_scripts: [
          {
            matches: ['https://*/*', 'http://localhost/*'],
            js: ['bridge.js'],
            run_at: 'document_start',
          },
          {
            matches: ['https://www.facebook.com/marketplace/create*'],
            js: ['facebook-autofill.js'],
            run_at: 'document_idle',
          },
        ],
      },
      null,
      2
    );

    const bridgeJs = `(() => {
  function announce() {
    window.postMessage({ type: 'MDRIVE_EXTENSION_READY', version: '1.0.0' }, '*');
  }
  window.addEventListener('DOMContentLoaded', announce);
  announce();

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'MDRIVE_PING_EXTENSION') {
      announce();
      return;
    }
    if (event.data.type === 'MDRIVE_PREPARE_MARKETPLACE_AD' && event.data.payload) {
      const payload = { ...event.data.payload, savedAt: Date.now() };
      chrome.storage.local.set({ mdrivePendingListing: payload }, () => {
        window.postMessage({ type: 'MDRIVE_EXTENSION_ACK', savedAt: payload.savedAt }, '*');
      });
    }
  });
})();
`;

    const facebookAutofillJs = `(() => {
  const MAKE_MAP = {
    'מרצדס': 'Mercedes-Benz',
    'מרצדס-בנץ': 'Mercedes-Benz',
    'ב.מ.וו': 'BMW',
    'במוו': 'BMW',
    'אאודי': 'Audi',
    'טויוטה': 'Toyota',
    'יונדאי': 'Hyundai',
    'קיה': 'Kia',
    'מאזדה': 'Mazda',
    'פולקסווגן': 'Volkswagen',
    'פורשה': 'Porsche',
    'לקסוס': 'Lexus',
    'וולוו': 'Volvo',
    'טסלה': 'Tesla',
    'ניסאן': 'Nissan',
    'הונדה': 'Honda',
    'סקודה': 'Skoda',
    'סיאט': 'SEAT',
    'קופרה': 'CUPRA',
    'פיגו': 'Peugeot',
    'פיג׳ו': 'Peugeot',
    'רנו': 'Renault',
    'סיטרואן': 'Citroen',
    'פורד': 'Ford',
    'שברולט': 'Chevrolet',
    'ג׳יפ': 'Jeep',
    'גיפ': 'Jeep',
    'לנד רובר': 'Land Rover',
    'מיצובישי': 'Mitsubishi',
    'סובארו': 'Subaru',
    'סוזוקי': 'Suzuki',
    'מיני': 'MINI',
    'אלפא רומיאו': 'Alfa Romeo',
    'אופל': 'Opel',
    'מזארטי': 'Maserati',
    'יגואר': 'Jaguar',
  };

  const FUEL_SYNONYMS = {
    'בנזין': ['בנזין', 'Gasoline', 'Petrol'],
    'דיזל': ['דיזל', 'Diesel'],
    'היברידי': ['היברידי', 'Hybrid'],
    'פלאג-אין': ['היברידי נטען', 'Plug-in hybrid', 'Hybrid'],
    'חשמלי': ['חשמלי', 'Electric'],
  };

  const TRANS_SYNONYMS = {
    'אוטומטית': ['אוטומטית', 'אוטומטי', 'Automatic'],
    'רובוטית': ['אוטומטית', 'Automatic'],
    'חשמלית': ['אוטומטית', 'Automatic'],
    'ידנית': ['ידנית', 'ידני', 'Manual'],
  };

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function setReactValue(el, value) {
    if (!el || value === undefined || value === null || value === '') return false;
    const str = String(value);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus();
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, str);
    } else {
      el.value = str;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function findFieldByKeywords(keywords) {
    const candidates = Array.from(document.querySelectorAll('input, textarea, [role="combobox"], [aria-haspopup="listbox"]'));
    for (const el of candidates) {
      if (el.offsetParent === null && el.type !== 'file') continue;
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      const ph = (el.getAttribute('placeholder') || '').toLowerCase();
      const labelEl = el.closest('label');
      const labelText = (labelEl ? labelEl.innerText : '').toLowerCase();
      const hay = aria + ' ' + ph + ' ' + labelText;
      if (keywords.some((k) => hay.includes(k.toLowerCase()))) {
        return el;
      }
    }
    return null;
  }

  async function selectDropdownByKeywords(triggerKeywords, valueOptions) {
    const trigger = findFieldByKeywords(triggerKeywords);
    if (!trigger) return false;
    if (trigger.tagName === 'INPUT' || trigger.tagName === 'TEXTAREA') {
      return setReactValue(trigger, valueOptions[0]);
    }
    trigger.click();
    await sleep(380);
    const options = Array.from(document.querySelectorAll('[role="option"], [role="menuitemradio"], [role="menuitem"]'));
    for (const target of valueOptions) {
      if (!target) continue;
      const normTarget = String(target).trim().toLowerCase();
      const match = options.find((opt) => {
        const txt = (opt.textContent || '').trim().toLowerCase();
        return txt === normTarget || txt.includes(normTarget) || normTarget.includes(txt);
      });
      if (match) {
        match.click();
        await sleep(220);
        return true;
      }
    }
    document.body.click();
    await sleep(120);
    return false;
  }

  async function attachImageIfAvailable(imageUrl) {
    if (!imageUrl) return false;
    const fileInput = document.querySelector('input[type="file"][accept*="image"]');
    if (!fileInput) return false;
    try {
      const resp = await fetch(imageUrl);
      const blob = await resp.blob();
      const ext = (blob.type && blob.type.split('/')[1]) || 'jpg';
      const file = new File([blob], 'mdrive-vehicle.' + ext, { type: blob.type || 'image/jpeg' });
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  function renderHelperOverlay(listing, statusLines) {
    const existing = document.getElementById('mdrive-autofill-panel');
    if (existing) existing.remove();
    const box = document.createElement('div');
    box.id = 'mdrive-autofill-panel';
    box.dir = 'rtl';
    box.style.cssText = 'position:fixed;top:76px;left:18px;z-index:999999;width:300px;background:#09090b;color:#f4f4f5;border:1px solid #10b981;border-radius:12px;padding:14px;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,0.45);font-size:12px;line-height:1.5;';
    box.innerHTML = \`
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;border-bottom:1px solid #27272a;padding-bottom:8px;">
        <strong style="color:#34d399;font-size:13px;">M DRIVE · מילוי מרקטפלייס</strong>
        <button id="mdrive-close-panel" style="background:none;border:none;color:#a1a1aa;cursor:pointer;font-size:15px;">✕</button>
      </div>
      <div style="font-weight:600;margin-bottom:6px;color:#fff;">\${listing.make || ''} \${listing.model || ''} \${listing.year || ''}</div>
      <div id="mdrive-status-list" style="color:#d4d4d8;font-size:11px;margin-bottom:10px;">\${statusLines.join('<br/>')}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button id="mdrive-refill-btn" style="flex:1;background:#10b981;color:#fff;border:none;border-radius:7px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;">מלא שדות שוב</button>
        <button id="mdrive-copy-desc-btn" style="background:#27272a;color:#fff;border:1px solid #3f3f46;border-radius:7px;padding:7px 10px;font-weight:600;cursor:pointer;font-size:11px;">העתק תיאור AI</button>
      </div>
    \`;
    document.body.appendChild(box);
    document.getElementById('mdrive-close-panel').onclick = () => box.remove();
    document.getElementById('mdrive-refill-btn').onclick = () => void runFill(listing);
    document.getElementById('mdrive-copy-desc-btn').onclick = () => {
      navigator.clipboard.writeText(listing.description || '').catch(() => {});
      const btn = document.getElementById('mdrive-copy-desc-btn');
      if (btn) btn.textContent = 'הועתק!';
    };
  }

  async function runFill(listing) {
    const statusLines = [];
    await sleep(900);

    // Ensure Vehicle type is Car/Truck if selector is present
    await selectDropdownByKeywords(['סוג הרכב', 'Vehicle type'], ['רכב/משאית', 'מכונית/משאית', 'Car/Truck', 'Car/truck']);

    const makeEn = MAKE_MAP[listing.make] || listing.make;
    const okMake = await selectDropdownByKeywords(['יצרן', 'Make'], [listing.make, makeEn]);
    statusLines.push((okMake ? '✓ ' : '• ') + 'יצרן: ' + (listing.make || ''));
    if (okMake) await sleep(550);

    const okYear = await selectDropdownByKeywords(['שנה', 'שנת', 'Year'], [String(listing.year || '')]);
    statusLines.push((okYear ? '✓ ' : '• ') + 'שנה: ' + (listing.year || ''));

    const modelInput = findFieldByKeywords(['דגם', 'Model']);
    let okModel = false;
    if (modelInput) {
      okModel = await selectDropdownByKeywords(['דגם', 'Model'], [listing.model]);
    }
    statusLines.push((okModel ? '✓ ' : '• ') + 'דגם: ' + (listing.model || ''));

    const mileageEl = findFieldByKeywords(['קילומטראז', 'ק"מ', 'Mileage']);
    const okMileage = mileageEl ? setReactValue(mileageEl, listing.mileage) : false;
    statusLines.push((okMileage ? '✓ ' : '• ') + 'ק״מ: ' + (listing.mileage || ''));

    const priceEl = findFieldByKeywords(['מחיר', 'Price']);
    const okPrice = priceEl ? setReactValue(priceEl, listing.price) : false;
    statusLines.push((okPrice ? '✓ ' : '• ') + 'מחיר: ₪' + (listing.price || ''));

    const descEl = findFieldByKeywords(['תיאור', 'Description']);
    const okDesc = descEl ? setReactValue(descEl, listing.description) : false;
    statusLines.push((okDesc ? '✓ ' : '• ') + 'תיאור AI מלא');

    if (listing.fuelType) {
      await selectDropdownByKeywords(['סוג דלק', 'דלק', 'Fuel type'], FUEL_SYNONYMS[listing.fuelType] || [listing.fuelType]);
    }
    if (listing.transmission) {
      await selectDropdownByKeywords(['תיבת הילוכים', 'תמסורת', 'Transmission'], TRANS_SYNONYMS[listing.transmission] || [listing.transmission]);
    }

    const okImg = await attachImageIfAvailable(listing.imageUrl);
    if (okImg) statusLines.push('✓ תמונת רכב צורפה');

    renderHelperOverlay(listing, statusLines);
  }

  chrome.storage.local.get('mdrivePendingListing', (res) => {
    const listing = res && res.mdrivePendingListing;
    if (!listing) return;
    if (Date.now() - (listing.savedAt || 0) > 15 * 60 * 1000) return;
    void runFill(listing);
  });
})();
`;

    const readmeTxt = `התקנת תוסף M DRIVE למילוי אוטומטי ב-Facebook Marketplace (חד-פעמי, 30 שניות):

1. חלץ (Extract) את קובץ ה-ZIP לתיקייה במחשב.
2. פתח בכרום את הכתובת: chrome://extensions
3. הפעל למעלה בצד את המתג "מצב מפתח" (Developer mode).
4. לחץ על "טען תוסף לא ארוז" (Load unpacked) ובחר את התיקייה שחילצת.

מעכשיו, בכל לחיצה על "צור ומלא אוטומטית ב-Marketplace" במערכת M DRIVE:
התיאור, המחיר, הקילומטראז', הדגם, השנה והתמונה יוזנו ישירות בדף יצירת המודעה בפייסבוק!
`;

    const zipBuf = createZipBuffer([
      { name: 'manifest.json', content: manifestJson },
      { name: 'bridge.js', content: bridgeJs },
      { name: 'facebook-autofill.js', content: facebookAutofillJs },
      { name: 'README.txt', content: readmeTxt },
    ]);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="mdrive-marketplace-autofill.zip"');
    res.send(zipBuf);
  });

  // ---------------------------------------------------------
  // Live Meta Automotive Vehicle Catalog CSV Feed (Public Vehicles)
  // ---------------------------------------------------------
  function decodeFirestoreValue(field: Record<string, unknown> | undefined): unknown {
    if (!field || typeof field !== 'object') return undefined;
    if ('stringValue' in field) return field.stringValue;
    if ('integerValue' in field) return Number(field.integerValue);
    if ('doubleValue' in field) return Number(field.doubleValue);
    if ('booleanValue' in field) return Boolean(field.booleanValue);
    return undefined;
  }

  app.get('/api/feeds/meta-vehicles.csv', async (req: Request, res: Response) => {
    const baseUrl = getBaseAppUrl(req);
    const headers = [
      'vehicle_id',
      'title',
      'description',
      'url',
      'make',
      'model',
      'year',
      'mileage.value',
      'mileage.unit',
      'image[0].url',
      'transmission',
      'fuel_type',
      'exterior_color',
      'state_of_vehicle',
      'condition',
      'availability',
      'price',
    ];

    if (!firebaseProjectId || !firebaseApiKey) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(headers.join(',') + '\r\n');
      return;
    }

    try {
      const restUrl = new URL(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/vehicles`
      );
      restUrl.searchParams.set('pageSize', '100');
      restUrl.searchParams.set('key', firebaseApiKey);

      const fsRes = await fetch(restUrl.toString());
      if (!fsRes.ok) {
        throw new Error(`Firestore REST HTTP ${fsRes.status}`);
      }
      const fsJson = (await fsRes.json()) as {
        documents?: Array<{ name: string; fields?: Record<string, Record<string, unknown>> }>;
      };

      const rows: string[] = [headers.join(',')];
      for (const docItem of fsJson.documents || []) {
        const id = docItem.name.split('/').pop() || '';
        const f = docItem.fields || {};
        const status = String(decodeFirestoreValue(f.status) || 'available');
        if (status !== 'available') continue;

        const make = String(decodeFirestoreValue(f.make) || '');
        const model = String(decodeFirestoreValue(f.model) || '');
        const trim = String(decodeFirestoreValue(f.trim) || '');
        const year = Number(decodeFirestoreValue(f.year) || new Date().getFullYear());
        const price = Number(decodeFirestoreValue(f.price) || 0);
        const mileage = Number(decodeFirestoreValue(f.mileage) || 0);
        const transmission = String(decodeFirestoreValue(f.transmission) || 'אוטומטית');
        const fuelType = String(decodeFirestoreValue(f.fuelType) || 'בנזין');
        const color = String(decodeFirestoreValue(f.color) || '');
        const description =
          String(decodeFirestoreValue(f.description) || '') ||
          `${make} ${model} ${trim} שנת ${year}, ${mileage.toLocaleString('he-IL')} ק״מ. זמין באולם התצוגה M DRIVE עם אפשרויות מימון וטרייד-אין.`;
        const rawImage = String(decodeFirestoreValue(f.mainImageUrl) || '');
        const imageUrl = rawImage.startsWith('https://') ? rawImage : '';

        const metaTrans = transmission === 'ידנית' ? 'MANUAL' : 'AUTOMATIC';
        const metaFuel =
          fuelType === 'חשמלי'
            ? 'ELECTRIC'
            : fuelType === 'היברידי'
              ? 'HYBRID'
              : fuelType === 'פלאג-אין'
                ? 'PLUGIN_HYBRID'
                : fuelType === 'דיזל'
                  ? 'DIESEL'
                  : 'GASOLINE';

        const vehicleUrl = `${baseUrl}/vehicles/${encodeURIComponent(id)}?src=facebook_marketplace`;
        const title = `${make} ${model}${trim ? ` ${trim}` : ''} ${year}`.trim();

        rows.push(
          [
            id,
            title,
            description,
            vehicleUrl,
            make,
            model,
            year,
            mileage,
            'KM',
            imageUrl,
            metaTrans,
            metaFuel,
            color,
            'USED',
            'excellent',
            'in stock',
            `${Math.round(price)} ILS`,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send('\uFEFF' + rows.join('\r\n'));
    } catch {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(headers.join(',') + '\r\n');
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

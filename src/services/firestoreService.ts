import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  enableNetwork,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from '../lib/firebase';
import { apiPost, type PendingMetaInquiryItem } from '../lib/api';
import { downscaleDataUrlForThumbnail } from './storageService';
import { DEFAULT_CONTACT_SETTINGS } from '../types/mdrive';
import type {
  Vehicle,
  VehiclePrivateFinancial,
  VehicleImage,
  Expense,
  Customer,
  Lead,
  CrmActivity,
  FinancingRequest,
  TradeInRequest,
  Deal,
  DealPrivateProfit,
  Publication,
  UserProfile,
  SiteContactSettings,
  SocialIntegrationSettings,
} from '../types/mdrive';

function cleanPayload(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') {
      out[k] = v;
    }
  }
  return out;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function isTransientOfflineError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('could not reach') ||
    msg.includes('network')
  );
}

async function withOfflineRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientOfflineError(err) || attempt === maxRetries) {
        throw err;
      }
      await enableNetwork(db).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
    }
  }
  throw lastError;
}

// ---------------------------------------------------------
// Vehicles (Public) & Private Financials
// ---------------------------------------------------------
export async function fetchPublicVehicles(maxItems = 60): Promise<Vehicle[]> {
  try {
    return await withOfflineRetry(async () => {
      const q = query(collection(db, 'vehicles'), orderBy('createdAt', 'desc'), limit(maxItems));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Vehicle, 'id'>) }));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vehicles');
  }
}

export async function fetchVehicleById(vehicleId: string): Promise<Vehicle | null> {
  try {
    return await withOfflineRetry(async () => {
      const snap = await getDoc(doc(db, 'vehicles', vehicleId));
      if (!snap.exists()) return null;
      return { id: snap.id, ...(snap.data() as Omit<Vehicle, 'id'>) };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `vehicles/${vehicleId}`);
  }
}

export async function fetchVehicleImages(vehicleId: string): Promise<VehicleImage[]> {
  try {
    return await withOfflineRetry(async () => {
      const q = query(
        collection(db, 'vehicle_images'),
        where('vehicleId', '==', vehicleId),
        limit(40)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehicleImage, 'id'>) }));
      return list.sort((a, b) => a.order - b.order);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vehicle_images');
  }
}

export async function createVehicleWithFinancials(
  vehicleInput: Omit<Vehicle, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  financialInput?: Omit<VehiclePrivateFinancial, 'id' | 'vehicleId' | 'updatedBy' | 'updatedAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות כדי להוסיף רכב.');

  const vehicleId = generateId('veh');
  const vehiclePayload = cleanPayload({
    ...vehicleInput,
    year: Math.round(Number(vehicleInput.year)),
    price: Number(vehicleInput.price),
    mileage: Math.round(Number(vehicleInput.mileage)),
    hand: Math.round(Number(vehicleInput.hand)),
    horsepower: vehicleInput.horsepower ? Math.round(Number(vehicleInput.horsepower)) : undefined,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'vehicles', vehicleId), vehiclePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vehicles/${vehicleId}`);
  }

  if (financialInput) {
    const finPayload = cleanPayload({
      vehicleId,
      purchasePrice: Number(financialInput.purchasePrice || 0),
      purchaseDate: financialInput.purchaseDate,
      supplierName: financialInput.supplierName,
      supplierPhone: financialInput.supplierPhone,
      totalExpenses: Number(financialInput.totalExpenses || 0),
      targetProfit:
        financialInput.targetProfit !== undefined && financialInput.targetProfit !== null
          ? Number(financialInput.targetProfit)
          : undefined,
      licensePlate: financialInput.licensePlate,
      notes: financialInput.notes,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    try {
      await setDoc(doc(db, 'vehicle_private_financials', vehicleId), finPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `vehicle_private_financials/${vehicleId}`);
    }
  }

  return vehicleId;
}

export async function updateVehiclePublic(
  vehicleId: string,
  updates: Partial<Omit<Vehicle, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  try {
    const existing = await fetchVehicleById(vehicleId);
    if (!existing) throw new Error('הרכב לא נמצא.');
    const merged = cleanPayload({
      make: updates.make ?? existing.make,
      model: updates.model ?? existing.model,
      trim: updates.trim ?? existing.trim,
      year: Math.round(Number(updates.year ?? existing.year)),
      price: Number(updates.price ?? existing.price),
      mileage: Math.round(Number(updates.mileage ?? existing.mileage)),
      hand: Math.round(Number(updates.hand ?? existing.hand)),
      engineVolume: updates.engineVolume ?? existing.engineVolume,
      horsepower: updates.horsepower !== undefined ? Math.round(Number(updates.horsepower)) : existing.horsepower,
      transmission: updates.transmission ?? existing.transmission,
      fuelType: updates.fuelType ?? existing.fuelType,
      color: updates.color ?? existing.color,
      testUntil: updates.testUntil ?? existing.testUntil,
      ownershipType: updates.ownershipType ?? existing.ownershipType,
      description: updates.description ?? existing.description,
      mainImageUrl: updates.mainImageUrl !== undefined ? updates.mainImageUrl : existing.mainImageUrl,
      status: updates.status ?? existing.status,
      featured: updates.featured ?? existing.featured,
      createdBy: existing.createdBy,
      createdAt: existing.createdAt,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'vehicles', vehicleId), merged);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicleId}`);
  }
}

export async function deleteVehicle(vehicleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicleId}`);
  }
}

export async function fetchVehiclePrivateFinancial(vehicleId: string): Promise<VehiclePrivateFinancial | null> {
  try {
    const snap = await getDoc(doc(db, 'vehicle_private_financials', vehicleId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<VehiclePrivateFinancial, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `vehicle_private_financials/${vehicleId}`);
  }
}

export async function fetchAllPrivateFinancials(maxItems = 100): Promise<VehiclePrivateFinancial[]> {
  try {
    const q = query(collection(db, 'vehicle_private_financials'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VehiclePrivateFinancial, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'vehicle_private_financials');
  }
}

export async function upsertVehiclePrivateFinancial(
  vehicleId: string,
  financialInput: Omit<VehiclePrivateFinancial, 'id' | 'vehicleId' | 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות מורשית.');
  const payload = cleanPayload({
    vehicleId,
    purchasePrice: Number(financialInput.purchasePrice || 0),
    purchaseDate: financialInput.purchaseDate,
    supplierName: financialInput.supplierName,
    supplierPhone: financialInput.supplierPhone,
    totalExpenses: Number(financialInput.totalExpenses || 0),
    targetProfit:
      financialInput.targetProfit !== undefined && financialInput.targetProfit !== null
        ? Number(financialInput.targetProfit)
        : undefined,
    licensePlate: financialInput.licensePlate,
    notes: financialInput.notes,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'vehicle_private_financials', vehicleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vehicle_private_financials/${vehicleId}`);
  }
}

export async function addVehicleImageRecord(
  vehicleId: string,
  storagePath: string,
  url: string,
  order: number,
  isPrimary: boolean,
  mainImageUrlOverride?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות.');
  const imageId = generateId('img');
  try {
    await setDoc(doc(db, 'vehicle_images', imageId), {
      vehicleId,
      storagePath,
      url,
      order,
      isPrimary,
      uploadedBy: uid,
      createdAt: serverTimestamp(),
    });
    if (isPrimary) {
      const thumb = mainImageUrlOverride || (await downscaleDataUrlForThumbnail(url));
      await updateVehiclePublic(vehicleId, { mainImageUrl: thumb });
    }
    return imageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vehicle_images/${imageId}`);
  }
}

export async function setPrimaryVehicleImage(
  vehicleId: string,
  targetImg: VehicleImage,
  allImages: VehicleImage[]
): Promise<void> {
  try {
    const thumb = await downscaleDataUrlForThumbnail(targetImg.url);
    await Promise.all(
      allImages
        .filter((img) => img.isPrimary && img.id !== targetImg.id)
        .map((img) => updateDoc(doc(db, 'vehicle_images', img.id), { isPrimary: false }))
    );
    if (!targetImg.isPrimary) {
      await updateDoc(doc(db, 'vehicle_images', targetImg.id), { isPrimary: true });
    }
    await updateVehiclePublic(vehicleId, { mainImageUrl: thumb });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vehicle_images/${targetImg.id}`);
  }
}

export async function deleteVehicleImageRecord(imageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vehicle_images', imageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicle_images/${imageId}`);
  }
}

// ---------------------------------------------------------
// Public & Customer Lead / Financing / Trade-in Submissions
// ---------------------------------------------------------
export async function submitLead(input: {
  fullName: string;
  phone: string;
  email?: string;
  message?: string;
  vehicleId?: string;
  vehicleTitle?: string;
  publicationId?: string;
  source: Lead['source'];
}): Promise<string> {
  const validated = await apiPost<{
    valid: boolean;
    sanitized: { fullName: string; phone: string; email: string; message: string };
  }>('/api/validate/lead', input);

  const leadId = generateId('lead');
  const payload = cleanPayload({
    userId: auth.currentUser?.uid,
    vehicleId: input.vehicleId,
    vehicleTitle: input.vehicleTitle,
    publicationId: input.publicationId,
    fullName: validated.sanitized.fullName,
    phone: validated.sanitized.phone,
    email: validated.sanitized.email,
    message: validated.sanitized.message,
    source: input.source,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'leads', leadId), payload);
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leads/${leadId}`);
  }
}

export async function submitFinancingRequest(input: {
  vehicleId?: string;
  vehicleTitle?: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalId?: string;
  requestedAmount: number;
  downPayment: number;
  months: number;
  annualRatePercent?: number;
  estimatedMonthlyPayment?: number;
  employmentStatus?: string;
  monthlyIncome?: number;
  notes?: string;
}): Promise<string> {
  const validated = await apiPost<{
    valid: boolean;
    sanitized: { fullName: string; phone: string; email: string; nationalId?: string; message: string };
  }>('/api/validate/lead', {
    fullName: input.fullName,
    phone: input.phone,
    email: input.email,
    nationalId: input.nationalId,
    message: input.notes || '',
  });

  const requestId = generateId('fin');
  const payload = cleanPayload({
    userId: auth.currentUser?.uid,
    vehicleId: input.vehicleId,
    vehicleTitle: input.vehicleTitle,
    fullName: validated.sanitized.fullName,
    phone: validated.sanitized.phone,
    email: validated.sanitized.email,
    nationalId: validated.sanitized.nationalId || undefined,
    requestedAmount: Number(input.requestedAmount),
    downPayment: Number(input.downPayment || 0),
    months: Number(input.months),
    annualRatePercent:
      input.annualRatePercent !== undefined ? Number(input.annualRatePercent) : undefined,
    estimatedMonthlyPayment:
      input.estimatedMonthlyPayment !== undefined ? Number(input.estimatedMonthlyPayment) : undefined,
    employmentStatus: input.employmentStatus,
    monthlyIncome: input.monthlyIncome ? Number(input.monthlyIncome) : undefined,
    notes: validated.sanitized.message,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'financing_requests', requestId), payload);
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `financing_requests/${requestId}`);
  }
}

export async function submitTradeInRequest(input: {
  targetVehicleId?: string;
  targetVehicleTitle?: string;
  fullName: string;
  phone: string;
  email?: string;
  currentLicensePlate?: string;
  currentMake: string;
  currentModel: string;
  currentTrim?: string;
  currentFuelType?: string;
  currentTransmission?: string;
  currentYear: number;
  currentMileage: number;
  currentHand: number;
  conditionNotes?: string;
}): Promise<string> {
  const validated = await apiPost<{
    valid: boolean;
    sanitized: { fullName: string; phone: string; email: string; message: string };
  }>('/api/validate/lead', {
    fullName: input.fullName,
    phone: input.phone,
    email: input.email,
    message: input.conditionNotes || '',
  });

  const requestId = generateId('trd');
  const payload = cleanPayload({
    userId: auth.currentUser?.uid,
    targetVehicleId: input.targetVehicleId,
    targetVehicleTitle: input.targetVehicleTitle,
    fullName: validated.sanitized.fullName,
    phone: validated.sanitized.phone,
    email: validated.sanitized.email,
    currentLicensePlate: input.currentLicensePlate?.replace(/\D/g, '').slice(0, 12) || undefined,
    currentMake: input.currentMake.trim(),
    currentModel: input.currentModel.trim(),
    currentTrim: input.currentTrim?.trim() || undefined,
    currentFuelType: input.currentFuelType?.trim() || undefined,
    currentTransmission: input.currentTransmission?.trim() || undefined,
    currentYear: Number(input.currentYear),
    currentMileage: Number(input.currentMileage),
    currentHand: Number(input.currentHand),
    conditionNotes: validated.sanitized.message,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'trade_in_requests', requestId), payload);
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trade_in_requests/${requestId}`);
  }
}

// ---------------------------------------------------------
// Site Contact Settings (Publicly Readable, Admin Editable)
// ---------------------------------------------------------
export async function fetchSiteContactSettings(): Promise<SiteContactSettings> {
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'contact'));
    if (!snap.exists()) {
      return { ...DEFAULT_CONTACT_SETTINGS };
    }
    return {
      ...DEFAULT_CONTACT_SETTINGS,
      ...(snap.data() as Partial<SiteContactSettings>),
    };
  } catch {
    return { ...DEFAULT_CONTACT_SETTINGS };
  }
}

export async function saveSiteContactSettings(input: SiteContactSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות מנהל כדי לעדכן את פרטי יצירת הקשר.');
  const payload = cleanPayload({
    showroomName: input.showroomName.trim(),
    address: input.address.trim(),
    phone: input.phone.trim(),
    whatsappPhone: input.whatsappPhone?.trim() || undefined,
    email: input.email.trim(),
    hoursWeekdays: input.hoursWeekdays.trim(),
    hoursFriday: input.hoursFriday.trim(),
    appointmentNote: input.appointmentNote?.trim() || undefined,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'site_settings', 'contact'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'site_settings/contact');
  }
}

// ---------------------------------------------------------
// Admin & Staff Operational Services
// ---------------------------------------------------------
export async function fetchAllLeads(maxItems = 100): Promise<Lead[]> {
  try {
    const q = query(collection(db, 'leads'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leads');
  }
}

export async function updateLead(lead: Lead, updates: Partial<Lead>): Promise<void> {
  try {
    const payload = cleanPayload({
      ...lead,
      ...updates,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'leads', lead.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leads/${lead.id}`);
  }
}

export async function fetchAllCustomers(maxItems = 100): Promise<Customer[]> {
  try {
    const q = query(collection(db, 'customers'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers');
  }
}

export async function createCustomer(
  input: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const customerId = generateId('cust');
  const payload = cleanPayload({
    ...input,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'customers', customerId), payload);
    return customerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${customerId}`);
  }
}

export async function updateCustomer(customer: Customer, updates: Partial<Customer>): Promise<void> {
  try {
    const payload = cleanPayload({
      ...customer,
      ...updates,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'customers', customer.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${customer.id}`);
  }
}

export async function fetchCrmActivities(maxItems = 100): Promise<CrmActivity[]> {
  try {
    const q = query(collection(db, 'crm_activities'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmActivity, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'crm_activities');
  }
}

export async function createCrmActivity(
  input: Omit<CrmActivity, 'id' | 'createdBy' | 'createdAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const activityId = generateId('crm');
  const payload = cleanPayload({
    ...input,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'crm_activities', activityId), payload);
    return activityId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `crm_activities/${activityId}`);
  }
}

export async function toggleCrmActivity(activity: CrmActivity, completed: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'crm_activities', activity.id), { completed });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `crm_activities/${activity.id}`);
  }
}

export async function fetchAllFinancingRequests(maxItems = 100): Promise<FinancingRequest[]> {
  try {
    const q = query(collection(db, 'financing_requests'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancingRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'financing_requests');
  }
}

export async function updateFinancingRequest(
  reqItem: FinancingRequest,
  updates: Partial<FinancingRequest>
): Promise<void> {
  try {
    const payload = cleanPayload({
      ...reqItem,
      ...updates,
      reviewedBy: auth.currentUser?.uid || reqItem.reviewedBy,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'financing_requests', reqItem.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `financing_requests/${reqItem.id}`);
  }
}

export async function fetchAllTradeInRequests(maxItems = 100): Promise<TradeInRequest[]> {
  try {
    const q = query(collection(db, 'trade_in_requests'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TradeInRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'trade_in_requests');
  }
}

export async function updateTradeInRequest(
  reqItem: TradeInRequest,
  updates: Partial<TradeInRequest>
): Promise<void> {
  try {
    const mergedEstimated =
      'estimatedOffer' in updates ? updates.estimatedOffer : reqItem.estimatedOffer;
    const payload = cleanPayload({
      ...reqItem,
      ...updates,
      estimatedOffer:
        mergedEstimated !== undefined && mergedEstimated !== null && !Number.isNaN(Number(mergedEstimated))
          ? Number(mergedEstimated)
          : undefined,
      reviewedBy: auth.currentUser?.uid || reqItem.reviewedBy,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'trade_in_requests', reqItem.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trade_in_requests/${reqItem.id}`);
  }
}

export async function fetchExpenses(vehicleId?: string): Promise<Expense[]> {
  try {
    const q = vehicleId
      ? query(collection(db, 'expenses'), where('vehicleId', '==', vehicleId), limit(100))
      : query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenses');
  }
}

export async function createExpense(
  input: Omit<Expense, 'id' | 'createdBy' | 'createdAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const expenseId = generateId('exp');
  const payload = cleanPayload({
    ...input,
    amount: Number(input.amount),
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'expenses', expenseId), payload);
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
  }
}

export async function fetchAllDeals(maxItems = 100): Promise<Deal[]> {
  try {
    const q = query(collection(db, 'deals'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Deal, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deals');
  }
}

export async function fetchDealPrivateProfits(maxItems = 100): Promise<DealPrivateProfit[]> {
  try {
    const q = query(collection(db, 'deal_private_profits'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DealPrivateProfit, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deal_private_profits');
  }
}

export async function createDeal(
  dealInput: Omit<Deal, 'id' | 'sellerUid' | 'createdAt' | 'updatedAt'>,
  profitInput?: { purchasePrice: number; totalExpenses: number; commissionAmount?: number }
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const dealId = generateId('deal');
  const salePrice = Number(dealInput.salePrice);

  const payload = cleanPayload({
    ...dealInput,
    sellerUid: uid,
    salePrice,
    financingAmount: dealInput.financingAmount ? Number(dealInput.financingAmount) : undefined,
    tradeInAllowance: dealInput.tradeInAllowance ? Number(dealInput.tradeInAllowance) : undefined,
    depositAmount: dealInput.depositAmount ? Number(dealInput.depositAmount) : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'deals', dealId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deals/${dealId}`);
  }

  if (dealInput.status === 'completed') {
    await updateVehiclePublic(dealInput.vehicleId, { status: 'sold' });
  } else if (dealInput.status === 'deposit_paid') {
    await updateVehiclePublic(dealInput.vehicleId, { status: 'reserved' });
  }

  if (profitInput) {
    const purchasePrice = Number(profitInput.purchasePrice || 0);
    const totalExpenses = Number(profitInput.totalExpenses || 0);
    const commissionAmount = Number(profitInput.commissionAmount || 0);
    const grossProfit = salePrice - purchasePrice;
    const netProfit = grossProfit - totalExpenses - commissionAmount;

    try {
      await setDoc(
        doc(db, 'deal_private_profits', dealId),
        cleanPayload({
          dealId,
          vehicleId: dealInput.vehicleId,
          purchasePrice,
          totalExpenses,
          salePrice,
          grossProfit,
          netProfit,
          commissionAmount: commissionAmount > 0 ? commissionAmount : undefined,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `deal_private_profits/${dealId}`);
    }
  }

  return dealId;
}

export async function updateDealStatus(deal: Deal, status: Deal['status']): Promise<void> {
  try {
    const payload = cleanPayload({
      ...deal,
      status,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'deals', deal.id), payload);
    if (status === 'completed') {
      await updateVehiclePublic(deal.vehicleId, { status: 'sold' });
    } else if (status === 'deposit_paid') {
      await updateVehiclePublic(deal.vehicleId, { status: 'reserved' });
    } else if (status === 'cancelled') {
      await updateVehiclePublic(deal.vehicleId, { status: 'available' });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deals/${deal.id}`);
  }
}

export async function fetchActivePublications(maxItems = 20): Promise<Publication[]> {
  try {
    const q = query(
      collection(db, 'publications'),
      where('status', '==', 'active'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Publication, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publications');
  }
}

export async function fetchAllPublications(maxItems = 100): Promise<Publication[]> {
  try {
    const q = query(collection(db, 'publications'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Publication, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publications');
  }
}

export async function createPublication(
  input: Omit<Publication, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const pubId = generateId('pub');
  const payload = cleanPayload({
    ...input,
    budget: Number(input.budget || 0),
    leadsCount: Number(input.leadsCount || 0),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'publications', pubId), payload);
    return pubId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `publications/${pubId}`);
  }
}

export async function updatePublication(pub: Publication, updates: Partial<Publication>): Promise<void> {
  try {
    const payload = cleanPayload({
      ...pub,
      ...updates,
      budget: updates.budget !== undefined ? Number(updates.budget) : pub.budget,
      leadsCount: updates.leadsCount !== undefined ? Number(updates.leadsCount) : pub.leadsCount,
      updatedAt: serverTimestamp(),
    });
    delete payload.id;
    await setDoc(doc(db, 'publications', pub.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publications/${pub.id}`);
  }
}

// ---------------------------------------------------------
// Users & RBAC Management (Admin Only for role changes)
// ---------------------------------------------------------
export async function fetchAllUsers(maxItems = 100): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserPermissions(
  targetUser: UserProfile,
  role: UserProfile['role'],
  canViewProfit: boolean,
  isActive: boolean
): Promise<void> {
  try {
    const payload = cleanPayload({
      uid: targetUser.uid,
      displayName: targetUser.displayName,
      email: targetUser.email,
      phone: targetUser.phone,
      role,
      canViewProfit: role === 'admin' ? true : canViewProfit,
      isActive,
      createdAt: targetUser.createdAt,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', targetUser.uid), payload);

    if (role === 'admin' && isActive) {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', targetUser.uid)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

// ---------------------------------------------------------
// Social Integrations (Meta / Facebook Marketplace & Instagram) & Lead Sync
// ---------------------------------------------------------
export async function fetchSocialIntegration(): Promise<SocialIntegrationSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'social_integrations', 'meta'));
    if (!snap.exists()) return null;
    return snap.data() as SocialIntegrationSettings;
  } catch {
    return null;
  }
}

export async function saveSocialIntegration(
  input: Omit<SocialIntegrationSettings, 'connectedBy' | 'updatedAt'>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות מנהל.');
  const payload = cleanPayload({
    provider: 'meta',
    connected: Boolean(input.connected),
    pageId: input.pageId?.trim() || undefined,
    pageName: input.pageName?.trim() || undefined,
    igAccountId: input.igAccountId?.trim() || undefined,
    igUsername: input.igUsername?.trim() || undefined,
    lastSyncedAt: input.lastSyncedAt || undefined,
    connectedBy: uid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'social_integrations', 'meta'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'social_integrations/meta');
  }
}

function matchVehicleFromMessage(message: string, vehicles: Vehicle[]): Vehicle | undefined {
  const lower = message.toLowerCase();
  if (!lower) return undefined;
  return vehicles.find((v) => {
    const make = v.make.toLowerCase();
    const model = v.model.toLowerCase();
    return make.length >= 2 && model.length >= 2 && lower.includes(make) && lower.includes(model);
  });
}

export async function importSocialInquiries(
  inquiries: PendingMetaInquiryItem[],
  vehicles: Vehicle[]
): Promise<{ addedCount: number; skippedCount: number }> {
  if (!inquiries || inquiries.length === 0) {
    return { addedCount: 0, skippedCount: 0 };
  }
  const existingLeads = await fetchAllLeads(200);
  const existingRefs = new Set(existingLeads.map((l) => l.externalRef).filter(Boolean));

  let addedCount = 0;
  let skippedCount = 0;

  for (const item of inquiries) {
    if (!item.externalRef || existingRefs.has(item.externalRef)) {
      skippedCount++;
      continue;
    }
    const matchedVeh = matchVehicleFromMessage(item.message || '', vehicles);
    const leadId = generateId('lead');
    const cleanName = (item.fullName || 'פונה מרשת חברתית').trim().slice(0, 120);
    const cleanPhone = (item.phone || 'בהודעה').trim().slice(0, 32);

    const payload = cleanPayload({
      vehicleId: matchedVeh?.id,
      vehicleTitle: matchedVeh ? `${matchedVeh.make} ${matchedVeh.model} (${matchedVeh.year})` : undefined,
      fullName: cleanName.length >= 2 ? cleanName : `${cleanName} (רשת)`,
      phone: cleanPhone.length >= 4 ? cleanPhone : 'בהודעה',
      message: (item.message || '').trim().slice(0, 2000),
      source: item.source,
      status: 'new',
      externalRef: item.externalRef.slice(0, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(doc(db, 'leads', leadId), payload);
      existingRefs.add(item.externalRef);
      addedCount++;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `leads/${leadId}`);
    }
  }

  return { addedCount, skippedCount };
}

export async function createManualSocialLead(input: {
  fullName: string;
  phone: string;
  message?: string;
  source: 'facebook_marketplace' | 'instagram' | 'facebook';
  vehicleId?: string;
  vehicleTitle?: string;
  publicationId?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('נדרשת התחברות לצוות.');
  const leadId = generateId('lead');
  const cleanName = input.fullName.trim().slice(0, 120);
  if (cleanName.length < 2) {
    throw new Error('נא להזין שם פונה (לפחות 2 תווים).');
  }
  const cleanPhone = (input.phone.trim() || 'בהודעה').slice(0, 32);
  const payload = cleanPayload({
    vehicleId: input.vehicleId,
    vehicleTitle: input.vehicleTitle,
    publicationId: input.publicationId,
    fullName: cleanName,
    phone: cleanPhone.length >= 4 ? cleanPhone : 'בהודעה',
    message: input.message?.trim().slice(0, 2000) || undefined,
    source: input.source,
    status: 'new',
    externalRef: `manual_social_${Date.now()}`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'leads', leadId), payload);
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leads/${leadId}`);
  }
}

// ---------------------------------------------------------
// Admin Delete & Handled-Items Cleanup Helpers
// ---------------------------------------------------------
async function deleteCollectionIdsInChunks(collectionName: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const chunkSize = 400;
  try {
    for (let i = 0; i < ids.length; i += chunkSize) {
      const slice = ids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const id of slice) {
        batch.delete(doc(db, collectionName, id));
      }
      await batch.commit();
    }
    return ids.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, collectionName);
  }
}

export async function deleteLead(leadId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leads/${leadId}`);
  }
}

export async function deleteLeadsBatch(leadIds: string[]): Promise<number> {
  return deleteCollectionIdsInChunks('leads', leadIds);
}

export async function deleteTradeInRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'trade_in_requests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trade_in_requests/${requestId}`);
  }
}

export async function deleteTradeInRequestsBatch(requestIds: string[]): Promise<number> {
  return deleteCollectionIdsInChunks('trade_in_requests', requestIds);
}

export async function deleteFinancingRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'financing_requests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `financing_requests/${requestId}`);
  }
}

export async function deleteFinancingRequestsBatch(requestIds: string[]): Promise<number> {
  return deleteCollectionIdsInChunks('financing_requests', requestIds);
}

export async function deleteCrmActivity(activityId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'crm_activities', activityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `crm_activities/${activityId}`);
  }
}

export async function deleteCrmActivitiesBatch(activityIds: string[]): Promise<number> {
  return deleteCollectionIdsInChunks('crm_activities', activityIds);
}

export async function deleteDeal(dealId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'deals', dealId));
    batch.delete(doc(db, 'deal_private_profits', dealId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `deals/${dealId}`);
  }
}

export async function deleteDealsBatch(dealIds: string[]): Promise<number> {
  if (dealIds.length === 0) return 0;
  const chunkSize = 200; // 2 deletes per deal = 400 ops max per batch
  try {
    for (let i = 0; i < dealIds.length; i += chunkSize) {
      const slice = dealIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const id of slice) {
        batch.delete(doc(db, 'deals', id));
        batch.delete(doc(db, 'deal_private_profits', id));
      }
      await batch.commit();
    }
    return dealIds.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'deals');
  }
}

export async function deletePublication(publicationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'publications', publicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publications/${publicationId}`);
  }
}

export async function deletePublicationsBatch(publicationIds: string[]): Promise<number> {
  return deleteCollectionIdsInChunks('publications', publicationIds);
}

export async function deleteCustomer(customerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${customerId}`);
  }
}



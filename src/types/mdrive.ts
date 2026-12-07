export type UserRole = 'admin' | 'staff' | 'customer';

export type VehicleStatus = 'available' | 'reserved' | 'sold';
export type TransmissionType = 'אוטומטית' | 'ידנית' | 'רובוטית' | 'חשמלית';
export type FuelType = 'בנזין' | 'דיזל' | 'היברידי' | 'פלאג-אין' | 'חשמלי';
export type OwnershipType = 'פרטית' | 'ליסינג' | 'השכרה' | 'חברה';

export type ExpenseCategory = 'mechanical' | 'bodywork' | 'licensing' | 'detailing' | 'marketing' | 'other';
export type LeadSource =
  | 'vehicle_inquiry'
  | 'contact_form'
  | 'financing'
  | 'trade_in'
  | 'campaign'
  | 'manual'
  | 'facebook_marketplace'
  | 'instagram'
  | 'facebook';
export type LeadStatus = 'new' | 'in_progress' | 'meeting_scheduled' | 'closed_won' | 'closed_lost';
export type CrmActivityType = 'call' | 'whatsapp' | 'meeting' | 'test_drive' | 'note';
export type FinancingStatus = 'new' | 'reviewing' | 'approved' | 'declined';
export type TradeInStatus = 'new' | 'inspecting' | 'offer_sent' | 'accepted' | 'declined';
export type PaymentMethod = 'cash' | 'financing' | 'trade_in' | 'mixed';
export type DealStatus = 'proposal' | 'deposit_paid' | 'completed' | 'cancelled';
export type PublicationChannel =
  | 'website_hero'
  | 'yad2'
  | 'facebook_marketplace'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'google_ads';
export type PublicationStatus = 'draft' | 'active' | 'paused' | 'ended';

export interface UserProfile {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  canViewProfit: boolean;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  trim?: string;
  year: number;
  price: number;
  mileage: number;
  hand: number;
  engineVolume?: string;
  horsepower?: number;
  transmission: TransmissionType;
  fuelType: FuelType;
  color?: string;
  testUntil?: string;
  ownershipType?: OwnershipType;
  description?: string;
  mainImageUrl?: string;
  status: VehicleStatus;
  featured: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VehiclePrivateFinancial {
  id: string;
  vehicleId: string;
  purchasePrice: number;
  purchaseDate?: string;
  supplierName?: string;
  supplierPhone?: string;
  totalExpenses: number;
  targetProfit?: number;
  licensePlate?: string;
  notes?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface VehicleImage {
  id: string;
  vehicleId: string;
  storagePath: string;
  url: string;
  order: number;
  isPrimary: boolean;
  uploadedBy: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  vehicleId: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  vendor?: string;
  expenseDate: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  userId?: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalId?: string;
  city?: string;
  address?: string;
  source?: string;
  notes?: string;
  assignedTo?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Lead {
  id: string;
  userId?: string;
  vehicleId?: string;
  vehicleTitle?: string;
  customerId?: string;
  fullName: string;
  phone: string;
  email?: string;
  message?: string;
  source: LeadSource;
  status: LeadStatus;
  assignedTo?: string;
  publicationId?: string;
  externalRef?: string;
  staffReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  repliedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmActivity {
  id: string;
  leadId?: string;
  customerId?: string;
  type: CrmActivityType;
  summary: string;
  dueDate?: string;
  completed: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface FinancingRequest {
  id: string;
  userId?: string;
  customerId?: string;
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
  status: FinancingStatus;
  reviewedBy?: string;
  staffReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  repliedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TradeInRequest {
  id: string;
  userId?: string;
  customerId?: string;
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
  estimatedOffer?: number;
  status: TradeInStatus;
  reviewedBy?: string;
  staffReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  repliedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Deal {
  id: string;
  vehicleId: string;
  vehicleTitle: string;
  customerId: string;
  customerName: string;
  sellerUid: string;
  salePrice: number;
  paymentMethod: PaymentMethod;
  financingAmount?: number;
  tradeInAllowance?: number;
  depositAmount?: number;
  status: DealStatus;
  notes?: string;
  dealDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DealPrivateProfit {
  id: string;
  dealId: string;
  vehicleId: string;
  purchasePrice: number;
  totalExpenses: number;
  salePrice: number;
  grossProfit: number;
  netProfit: number;
  commissionAmount?: number;
  updatedAt?: unknown;
}

export interface Publication {
  id: string;
  vehicleId?: string;
  vehicleTitle?: string;
  title: string;
  channel: PublicationChannel;
  adCopy?: string;
  budget: number;
  leadsCount: number;
  status: PublicationStatus;
  startDate: string;
  endDate?: string;
  externalPostId?: string;
  externalUrl?: string;
  aiTone?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SocialIntegrationSettings {
  provider: 'meta';
  connected: boolean;
  pageId?: string;
  pageName?: string;
  igAccountId?: string;
  igUsername?: string;
  lastSyncedAt?: string;
  connectedBy?: string;
  updatedAt?: unknown;
}

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  available: 'זמין למכירה',
  reserved: 'שמור',
  sold: 'נמכר',
};

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'חדש',
  in_progress: 'בטיפול',
  meeting_scheduled: 'תואמה פגישה',
  closed_won: 'נסגר בהצלחה',
  closed_lost: 'לא רלוונטי',
};

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  vehicle_inquiry: 'התעניינות ברכב',
  contact_form: 'טופס יצירת קשר',
  financing: 'בקשת מימון',
  trade_in: 'טרייד-אין',
  campaign: 'קמפיין שיווקי',
  manual: 'הזנה ידנית',
  facebook_marketplace: 'פייסבוק מרקטפלייס',
  instagram: 'אינסטגרם',
  facebook: 'פייסבוק',
};

export const FINANCING_STATUS_LABELS: Record<FinancingStatus, string> = {
  new: 'בקשה חדשה',
  reviewing: 'בבדיקה',
  approved: 'אושר',
  declined: 'נדחה',
};

export const TRADE_IN_STATUS_LABELS: Record<TradeInStatus, string> = {
  new: 'בקשה חדשה',
  inspecting: 'בבדיקת שמאות',
  offer_sent: 'נשלחה הצעה',
  accepted: 'אושרה עסקה',
  declined: 'נדחה',
};

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  proposal: 'הצעת מחיר',
  deposit_paid: 'שולמה מקדמה',
  completed: 'עסקה הושלמה',
  cancelled: 'בוטלה',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'מזומן / העברה',
  financing: 'מימון מלא / חלקי',
  trade_in: 'טרייד-אין',
  mixed: 'משולב (מימון + טרייד-אין)',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  mechanical: 'מכניקה וטיפול',
  bodywork: 'פחחות וצבע',
  licensing: 'רישוי וטסט',
  detailing: 'השבחה ודיטיילינג',
  marketing: 'פרסום ושיווק',
  other: 'אחר',
};

export const PUBLICATION_CHANNEL_LABELS: Record<PublicationChannel, string> = {
  website_hero: 'באנר ראשי באתר',
  yad2: 'יד2',
  facebook_marketplace: 'פייסבוק מרקטפלייס',
  facebook: 'פייסבוק',
  instagram: 'אינסטגרם',
  tiktok: 'טיקטוק',
  google_ads: 'גוגל ממומן',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: 'טיוטה',
  active: 'פעיל',
  paused: 'מושהה',
  ended: 'הסתיים',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'מנהל מערכת',
  staff: 'איש צוות / מכירות',
  customer: 'לקוח',
};

export function formatCurrencyILS(amount: number | undefined | null): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '₪0';
  return `₪${Math.round(amount).toLocaleString('he-IL')}`;
}

export function formatNumber(num: number | undefined | null): string {
  if (typeof num !== 'number' || Number.isNaN(num)) return '0';
  return num.toLocaleString('he-IL');
}

export interface VehiclePlateLookupData {
  licensePlate: string;
  make?: string;
  model?: string;
  trim?: string;
  year?: number;
  hand?: number;
  engineVolume?: string;
  horsepower?: number;
  transmission?: TransmissionType;
  fuelType?: FuelType;
  color?: string;
  testUntil?: string;
  ownershipType?: OwnershipType;
  firstOnRoad?: string;
  drivetrain?: string;
  bodyType?: string;
  isPersonalImport?: boolean;
}

export interface VehiclePlateLookupFieldInfo {
  key: string;
  label: string;
  section: 'public' | 'private';
  required: boolean;
}

export interface VehiclePlateLookupResponse {
  found: boolean;
  sourceDataset: 'active' | 'personal_import';
  vehicle: VehiclePlateLookupData;
  foundFields: VehiclePlateLookupFieldInfo[];
  missingFields: VehiclePlateLookupFieldInfo[];
}

export function isValidIsraeliId(rawId: string): boolean {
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

export interface SiteContactSettings {
  showroomName: string;
  address: string;
  phone: string;
  whatsappPhone?: string;
  email: string;
  hoursWeekdays: string;
  hoursFriday: string;
  appointmentNote?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export const DEFAULT_CONTACT_SETTINGS: SiteContactSettings = {
  showroomName: 'אולם התצוגה M DRIVE',
  address: 'אזור התעשייה והרכב המרכזי, ישראל',
  phone: '03-000-0000',
  whatsappPhone: '',
  email: 'sales@mdrive.co.il',
  hoursWeekdays: 'א׳–ה׳: 09:00–19:00',
  hoursFriday: 'ו׳: 09:00–14:00',
  appointmentNote: 'ניתן לתאם פגישה ונסיעת מבחן מראש.',
};

export function formatIsraeliWhatsAppUrl(rawPhone: string | undefined, message?: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  let intl = digits;
  if (digits.startsWith('0')) {
    intl = `972${digits.slice(1)}`;
  } else if (!digits.startsWith('972') && digits.length <= 10) {
    intl = `972${digits}`;
  }
  const base = `https://wa.me/${intl}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}

export function formatPhoneTelHref(rawPhone: string | undefined): string {
  const cleaned = (rawPhone || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

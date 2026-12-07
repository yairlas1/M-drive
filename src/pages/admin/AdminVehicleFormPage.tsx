import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowRight,
  Upload,
  Trash2,
  Star,
  Lock,
  Plus,
  Save,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Link2,
  ImagePlus,
} from 'lucide-react';
import {
  fetchVehicleById,
  fetchVehicleImages,
  fetchVehiclePrivateFinancial,
  fetchExpenses,
  createVehicleWithFinancials,
  updateVehiclePublic,
  upsertVehiclePrivateFinancial,
  addVehicleImageRecord,
  setPrimaryVehicleImage,
  deleteVehicleImageRecord,
  createExpense,
} from '../../services/firestoreService';
import {
  uploadVehicleImage,
  prepareLocalVehicleImage,
  deleteVehicleStorageFile,
  isValidImageUrlInput,
} from '../../services/storageService';
import { lookupVehicleByPlate } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { VehicleSocialAdModal } from '../../components/admin/VehicleSocialAdModal';
import {
  TransmissionType,
  FuelType,
  OwnershipType,
  VehicleStatus,
  VehicleImage,
  Expense,
  ExpenseCategory,
  VehiclePlateLookupResponse,
  EXPENSE_CATEGORY_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

interface PendingVehicleImage {
  tempId: string;
  storagePath: string;
  url: string;
  thumbnailUrl: string;
  isPrimary: boolean;
}

function formatFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'אין הרשאה לבצע פעולה זו. ודא שהתחברת עם חשבון המנהל.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw || fallback;
}

export function AdminVehicleFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { canViewProfit } = useAuth();

  // Plate lookup state
  const plateInputRef = useRef<HTMLInputElement>(null);
  const [lookupPlateInput, setLookupPlateInput] = useState(searchParams.get('plate') || '');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<VehiclePlateLookupResponse | null>(null);

  // Public Vehicle Fields
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [trim, setTrim] = useState('');
  const [year, setYear] = useState<string>(isEdit ? '2023' : String(new Date().getFullYear()));
  const [price, setPrice] = useState<string>('');
  const [mileage, setMileage] = useState<string>('');
  const [hand, setHand] = useState<string>(isEdit ? '1' : '');
  const [engineVolume, setEngineVolume] = useState('');
  const [horsepower, setHorsepower] = useState('');
  const [transmission, setTransmission] = useState<TransmissionType>('אוטומטית');
  const [fuelType, setFuelType] = useState<FuelType>('בנזין');
  const [color, setColor] = useState('');
  const [testUntil, setTestUntil] = useState('');
  const [ownershipType, setOwnershipType] = useState<OwnershipType>('פרטית');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<VehicleStatus>('available');
  const [featured, setFeatured] = useState(false);

  // Private Financial Fields (Profit-authorized only)
  const [purchasePrice, setPurchasePrice] = useState<string>('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [targetProfit, setTargetProfit] = useState(15000);
  const [licensePlate, setLicensePlate] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');

  // Images & Expenses
  const [images, setImages] = useState<VehicleImage[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingVehicleImage[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSuccess, setImageSuccess] = useState<string | null>(null);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [newExpCategory, setNewExpCategory] = useState<ExpenseCategory>('mechanical');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [newExpDesc, setNewExpDesc] = useState('');

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [adModalOpen, setAdModalOpen] = useState(false);

  useEffect(() => {
    if (!isEdit && searchParams.get('focus') === 'plate') {
      setTimeout(() => plateInputRef.current?.focus(), 60);
    }
  }, [isEdit, searchParams]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      try {
        const veh = await fetchVehicleById(id);
        if (!veh || !active) return;
        setMake(veh.make);
        setModel(veh.model);
        setTrim(veh.trim || '');
        setYear(String(veh.year));
        setPrice(String(veh.price));
        setMileage(String(veh.mileage));
        setHand(String(veh.hand));
        setEngineVolume(veh.engineVolume || '');
        setHorsepower(veh.horsepower ? String(veh.horsepower) : '');
        setTransmission(veh.transmission);
        setFuelType(veh.fuelType);
        setColor(veh.color || '');
        setTestUntil(veh.testUntil || '');
        setOwnershipType(veh.ownershipType || 'פרטית');
        setDescription(veh.description || '');
        setStatus(veh.status);
        setFeatured(veh.featured);

        const imgs = await fetchVehicleImages(id);
        if (active) setImages(imgs);

        if (canViewProfit) {
          const [fin, exps] = await Promise.all([
            fetchVehiclePrivateFinancial(id),
            fetchExpenses(id),
          ]);
          if (fin && active) {
            setPurchasePrice(fin.purchasePrice ? String(fin.purchasePrice) : '');
            setPurchaseDate(fin.purchaseDate || '');
            setSupplierName(fin.supplierName || '');
            setSupplierPhone(fin.supplierPhone || '');
            setTotalExpenses(fin.totalExpenses);
            setTargetProfit(fin.targetProfit || 0);
            setLicensePlate(fin.licensePlate || '');
            if (fin.licensePlate) setLookupPlateInput(fin.licensePlate);
            setPrivateNotes(fin.notes || '');
          }
          if (active) setExpenses(exps);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id, canViewProfit]);

  const executePlateLookup = async (rawPlate: string) => {
    const cleanPlate = rawPlate.replace(/\D/g, '');
    if (!/^[0-9]{5,8}$/.test(cleanPlate)) {
      setLookupError('נא להזין מספר רכב תקין (5 עד 8 ספרות).');
      return;
    }

    setLookupLoading(true);
    setLookupError(null);
    setError(null);
    setSuccessMsg(null);

    try {
      const result = await lookupVehicleByPlate(cleanPlate);
      setLookupResult(result);
      const v = result.vehicle;

      if (v.make) setMake(v.make);
      if (v.model) setModel(v.model);
      setTrim(v.trim || '');
      if (v.year) setYear(String(v.year));
      if (v.hand !== undefined) {
        setHand(String(v.hand));
      } else if (!isEdit) {
        setHand('');
      }
      setEngineVolume(v.engineVolume || '');
      setHorsepower(v.horsepower !== undefined ? String(v.horsepower) : '');
      if (v.transmission) setTransmission(v.transmission);
      if (v.fuelType) setFuelType(v.fuelType);
      setColor(v.color || '');
      setTestUntil(v.testUntil || '');
      if (v.ownershipType) setOwnershipType(v.ownershipType);
      setLicensePlate(v.licensePlate);
      setLookupPlateInput(v.licensePlate);
    } catch (err) {
      setLookupResult(null);
      setLookupError(
        err instanceof Error ? err.message : 'לא ניתן היה לאתר את הרכב במאגר משרד התחבורה.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handlePlateLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executePlateLookup(lookupPlateInput);
  };

  useEffect(() => {
    const paramPlate = searchParams.get('plate');
    if (!isEdit && paramPlate && /^[0-9]{5,8}$/.test(paramPlate.replace(/\D/g, ''))) {
      void executePlateLookup(paramPlate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentFieldValues: Record<string, string> = useMemo(
    () => ({
      make: make.trim(),
      model: model.trim(),
      trim: trim.trim(),
      year: year.trim(),
      price: price.trim(),
      mileage: mileage.trim(),
      hand: hand.trim(),
      engineVolume: engineVolume.trim(),
      horsepower: horsepower.trim(),
      transmission: transmission,
      fuelType: fuelType,
      color: color.trim(),
      testUntil: testUntil.trim(),
      ownershipType: ownershipType,
      licensePlate: licensePlate.trim(),
      purchasePrice: purchasePrice.trim(),
    }),
    [
      make,
      model,
      trim,
      year,
      price,
      mileage,
      hand,
      engineVolume,
      horsepower,
      transmission,
      fuelType,
      color,
      testUntil,
      ownershipType,
      licensePlate,
      purchasePrice,
    ]
  );

  const foundKeySet = useMemo(() => {
    if (!lookupResult) return new Set<string>();
    return new Set(lookupResult.foundFields.map((f) => f.key));
  }, [lookupResult]);

  const activeMissingFields = useMemo(() => {
    if (!lookupResult) return [];
    return lookupResult.missingFields.filter((f) => {
      if (f.section === 'private' && !canViewProfit) return false;
      return !currentFieldValues[f.key];
    });
  }, [lookupResult, canViewProfit, currentFieldValues]);

  const completedMissingFields = useMemo(() => {
    if (!lookupResult) return [];
    return lookupResult.missingFields.filter((f) => {
      if (f.section === 'private' && !canViewProfit) return false;
      return Boolean(currentFieldValues[f.key]);
    });
  }, [lookupResult, canViewProfit, currentFieldValues]);

  const missingKeySet = useMemo(
    () => new Set(activeMissingFields.map((f) => f.key)),
    [activeMissingFields]
  );

  const focusField = (key: string) => {
    const el = document.getElementById(`field-${key}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  };

  const getFieldClass = (key: string, extra = '') => {
    if (missingKeySet.has(key)) {
      return `w-full px-3 py-2 rounded-lg border border-amber-400 bg-amber-50/40 text-sm focus:outline-none focus:border-amber-600 ${extra}`;
    }
    return `w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-emerald-600 ${extra}`;
  };

  const renderFieldStatusTag = (key: string) => {
    if (!lookupResult) return null;
    if (missingKeySet.has(key)) {
      return <span className="text-[11px] font-medium text-amber-700 mr-1.5">(חסר להשלמה)</span>;
    }
    if (foundKeySet.has(key)) {
      return <span className="text-[11px] font-medium text-emerald-700 mr-1.5">(אותר אוטומטית)</span>;
    }
    return null;
  };

  const appendGovExtrasToDescription = () => {
    if (!lookupResult) return;
    const v = lookupResult.vehicle;
    const parts: string[] = [];
    if (v.bodyType) parts.push(`מרכב: ${v.bodyType}`);
    if (v.drivetrain) parts.push(`הנעה: ${v.drivetrain}`);
    if (v.firstOnRoad) parts.push(`עלייה לכביש: ${v.firstOnRoad}`);
    if (v.isPersonalImport) parts.push('ייבוא אישי');
    if (parts.length === 0) return;

    const line = parts.join(' | ');
    setDescription((prev) => {
      if (prev.includes(line)) return prev;
      return prev.trim() ? `${prev.trim()}\n${line}` : line;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!make.trim()) {
      setError('נא להזין יצרן.');
      focusField('make');
      return;
    }
    if (!model.trim()) {
      setError('נא להזין דגם.');
      focusField('model');
      return;
    }
    if (!year.trim() || Number(year) < 1970) {
      setError('נא להזין שנתון תקין.');
      focusField('year');
      return;
    }
    if (price.trim() === '' || Number(price) < 0) {
      setError('נא להשלים מחיר תצוגה ללקוח (₪) לפני השמירה.');
      focusField('price');
      return;
    }
    if (mileage.trim() === '' || Number(mileage) < 0) {
      setError('נא להשלים קילומטראז׳ לפני השמירה.');
      focusField('mileage');
      return;
    }
    if (hand.trim() === '' || Number(hand) < 0) {
      setError('נא להשלים מספר יד לפני השמירה.');
      focusField('hand');
      return;
    }

    setSaving(true);
    try {
      const publicData = {
        make: make.trim(),
        model: model.trim(),
        trim: trim.trim() || undefined,
        year: Number(year),
        price: Number(price),
        mileage: Number(mileage),
        hand: Number(hand),
        engineVolume: engineVolume.trim() || undefined,
        horsepower: horsepower ? Number(horsepower) : undefined,
        transmission,
        fuelType,
        color: color.trim() || undefined,
        testUntil: testUntil.trim() || undefined,
        ownershipType,
        description: description.trim() || undefined,
        status,
        featured,
      };

      const privateData = canViewProfit
        ? {
            purchasePrice: Number(purchasePrice || 0),
            purchaseDate: purchaseDate || undefined,
            supplierName: supplierName.trim() || undefined,
            supplierPhone: supplierPhone.trim() || undefined,
            totalExpenses: Number(totalExpenses || 0),
            targetProfit: Number(targetProfit || 0),
            licensePlate: licensePlate.trim() || undefined,
            notes: privateNotes.trim() || undefined,
          }
        : undefined;

      if (isEdit && id) {
        await updateVehiclePublic(id, publicData);
        if (privateData) {
          await upsertVehiclePrivateFinancial(id, privateData);
        }
        setSuccessMsg('פרטי הרכב נשמרו בהצלחה.');
      } else {
        const newId = await createVehicleWithFinancials(publicData, privateData);
        for (let i = 0; i < pendingImages.length; i++) {
          const item = pendingImages[i];
          await addVehicleImageRecord(
            newId,
            item.storagePath,
            item.url,
            i,
            item.isPrimary,
            item.thumbnailUrl
          );
        }
        setPendingImages([]);
        navigate(`/admin/vehicles/${newId}/edit`, { replace: true });
      }
    } catch (err) {
      setError(formatFriendlyError(err, 'שגיאה בשמירת הרכב.'));
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImageError(null);
    setImageSuccess(null);

    let addedCount = 0;
    const baseOrder = isEdit ? images.length : pendingImages.length;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        setUploadPercent(10);
        if (isEdit && id) {
          const { storagePath, url, thumbnailUrl } = await uploadVehicleImage(id, file, setUploadPercent);
          const isPrimary = images.length === 0 && addedCount === 0;
          const imgId = await addVehicleImageRecord(
            id,
            storagePath,
            url,
            baseOrder + i,
            isPrimary,
            thumbnailUrl
          );
          setImages((prev) => [
            ...prev,
            {
              id: imgId,
              vehicleId: id,
              storagePath,
              url,
              order: prev.length,
              isPrimary,
              uploadedBy: '',
            },
          ]);
        } else {
          const prepared = await prepareLocalVehicleImage(file, setUploadPercent);
          const isPrimary = pendingImages.length === 0 && addedCount === 0;
          setPendingImages((prev) => [
            ...prev,
            {
              tempId: `tmp_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
              storagePath: prepared.storagePath,
              url: prepared.url,
              thumbnailUrl: prepared.thumbnailUrl,
              isPrimary: prev.length === 0 ? true : isPrimary,
            },
          ]);
        }
        addedCount++;
      } catch (err) {
        setImageError(formatFriendlyError(err, 'שגיאה בהעלאת תמונה.'));
      } finally {
        setUploadPercent(null);
      }
    }

    if (addedCount > 0) {
      setImageSuccess(
        isEdit
          ? addedCount === 1
            ? 'התמונה נוספה ונשמרה לרכב.'
            : `${addedCount} תמונות נוספו ונשמרו לרכב.`
          : addedCount === 1
            ? 'התמונה צורפה ותישמר עם יצירת הרכב.'
            : `${addedCount} תמונות צורפו ויישמרו עם יצירת הרכב.`
      );
    }
  };

  const handleAddImageByUrl = async () => {
    setImageError(null);
    setImageSuccess(null);
    const validUrl = isValidImageUrlInput(imageUrlInput);
    if (!validUrl) {
      setImageError('נא להדביק קישור תמונה תקין המתחיל ב-https://');
      return;
    }

    try {
      setUploadPercent(50);
      if (isEdit && id) {
        const isPrimary = images.length === 0;
        const imgId = await addVehicleImageRecord(
          id,
          'external_url',
          validUrl,
          images.length,
          isPrimary,
          validUrl
        );
        setImages((prev) => [
          ...prev,
          {
            id: imgId,
            vehicleId: id,
            storagePath: 'external_url',
            url: validUrl,
            order: prev.length,
            isPrimary,
            uploadedBy: '',
          },
        ]);
        setImageSuccess('התמונה נוספה מהקישור.');
      } else {
        setPendingImages((prev) => [
          ...prev,
          {
            tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            storagePath: 'external_url',
            url: validUrl,
            thumbnailUrl: validUrl,
            isPrimary: prev.length === 0,
          },
        ]);
        setImageSuccess('התמונה צורפה ותישמר עם יצירת הרכב.');
      }
      setImageUrlInput('');
    } catch (err) {
      setImageError(formatFriendlyError(err, 'שגיאה בהוספת התמונה מהקישור.'));
    } finally {
      setUploadPercent(null);
    }
  };

  const handleSetPrimaryImage = async (img: VehicleImage) => {
    if (!id) return;
    setImageError(null);
    setImageSuccess(null);
    try {
      await setPrimaryVehicleImage(id, img, images);
      setImages((prev) => prev.map((item) => ({ ...item, isPrimary: item.id === img.id })));
      setImageSuccess('התמונה הראשית עודכנה.');
    } catch (err) {
      setImageError(formatFriendlyError(err, 'שגיאה בעדכון התמונה הראשית.'));
    }
  };

  const handleDeleteImage = async (img: VehicleImage) => {
    if (!id) return;
    setImageError(null);
    setImageSuccess(null);
    try {
      await deleteVehicleImageRecord(img.id);
      await deleteVehicleStorageFile(img.storagePath);
      const remaining = images.filter((item) => item.id !== img.id);
      if (img.isPrimary) {
        if (remaining.length > 0) {
          await setPrimaryVehicleImage(id, remaining[0], remaining);
          setImages(remaining.map((item, idx) => ({ ...item, isPrimary: idx === 0 })));
        } else {
          await updateVehiclePublic(id, { mainImageUrl: '' });
          setImages([]);
        }
      } else {
        setImages(remaining);
      }
      setImageSuccess('התמונה הוסרה.');
    } catch (err) {
      setImageError(formatFriendlyError(err, 'שגיאה במחיקת התמונה.'));
    }
  };

  const handleSetPendingPrimary = (tempId: string) => {
    setPendingImages((prev) => prev.map((item) => ({ ...item, isPrimary: item.tempId === tempId })));
  };

  const handleDeletePendingImage = (tempId: string) => {
    setPendingImages((prev) => {
      const next = prev.filter((item) => item.tempId !== tempId);
      if (next.length > 0 && !next.some((item) => item.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
  };

  const handleAddExpense = async () => {
    if (!id || !newExpAmount || !newExpDesc.trim()) return;
    const amount = Number(newExpAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const expId = await createExpense({
      vehicleId: id,
      category: newExpCategory,
      amount,
      description: newExpDesc.trim(),
      expenseDate: new Date().toISOString().slice(0, 10),
    });
    const newTotal = totalExpenses + amount;
    setTotalExpenses(newTotal);
    if (canViewProfit) {
      await upsertVehiclePrivateFinancial(id, {
        purchasePrice: Number(purchasePrice || 0),
        purchaseDate,
        supplierName,
        supplierPhone,
        totalExpenses: newTotal,
        targetProfit,
        licensePlate,
        notes: privateNotes,
      });
    }
    setExpenses((prev) => [
      {
        id: expId,
        vehicleId: id,
        category: newExpCategory,
        amount,
        description: newExpDesc.trim(),
        expenseDate: new Date().toISOString().slice(0, 10),
        createdBy: '',
      },
      ...prev,
    ]);
    setNewExpAmount('');
    setNewExpDesc('');
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">טוען נתוני רכב...</div>;
  }

  const numericPrice = Number(price || 0);
  const numericPurchase = Number(purchasePrice || 0);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/inventory"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowRight className="w-4 h-4" />
          חזרה לניהול מלאי
        </Link>
        <div className="flex items-center gap-3">
          {isEdit && id && (
            <button
              type="button"
              onClick={() => setAdModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              צור מודעת AI למרקטפלייס ואינסטגרם
            </button>
          )}
          <h2 className="text-xl font-bold font-display text-slate-900">
            {isEdit ? `עריכת רכב: ${make} ${model}` : 'הוספת רכב חדש למלאי'}
          </h2>
        </div>
      </div>

      {/* License Plate Quick Lookup Card (Separate Form above Main Vehicle Form) */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold font-display text-slate-900">
              איתור רכב לפי מספר רישוי (משרד התחבורה)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              הזן מספר רכב כדי למלא אוטומטית יצרן, דגם, שנתון, יד, מנוע, דלק וטסט — ולהציג רק את מה שנשאר להשלים.
            </p>
          </div>
          {lookupResult && (
            <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
              {lookupResult.sourceDataset === 'personal_import'
                ? 'נמצא במאגר יבוא אישי'
                : 'נמצא במאגר משרד התחבורה'}
            </span>
          )}
        </div>

        <form onSubmit={handlePlateLookupSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-stretch flex-1 max-w-md rounded-lg border border-slate-300 overflow-hidden bg-white focus-within:border-emerald-600">
            <div className="px-3 bg-blue-700 text-white flex flex-col items-center justify-center text-[10px] font-bold leading-tight select-none">
              <span>IL</span>
              <span>ישראל</span>
            </div>
            <input
              ref={plateInputRef}
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={lookupPlateInput}
              onChange={(e) => setLookupPlateInput(e.target.value.replace(/[^\d-]/g, '').slice(0, 11))}
              placeholder="68534802"
              className="flex-1 px-4 py-2.5 bg-amber-50/70 text-slate-900 font-mono text-base font-bold tracking-wider text-center focus:outline-none tabular-nums"
            />
          </div>

          <button
            type="submit"
            disabled={lookupLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {lookupLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                מאתר פרטים...
              </>
            ) : (
              <>
                <Search className="w-4 h-4 text-emerald-400" />
                אתר פרטי רכב
              </>
            )}
          </button>
        </form>

        {lookupError && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}

        {lookupResult && (
          <div className="pt-3 border-t border-slate-100 space-y-4">
            {/* Auto-found fields summary */}
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  אותרו ומולאו אוטומטית ({lookupResult.foundFields.length} שדות):
                </span>
                {(lookupResult.vehicle.bodyType ||
                  lookupResult.vehicle.drivetrain ||
                  lookupResult.vehicle.firstOnRoad) && (
                  <button
                    type="button"
                    onClick={appendGovExtrasToDescription}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    צרף נתוני מרכב והנעה לתיאור
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-700 bg-emerald-50/50 border border-emerald-200/80 rounded-lg p-3">
                {lookupResult.foundFields.map((f) => (
                  <span key={f.key} className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    {f.label}
                  </span>
                ))}
                {lookupResult.vehicle.firstOnRoad && (
                  <span className="text-slate-500">· עלייה לכביש: {lookupResult.vehicle.firstOnRoad}</span>
                )}
                {lookupResult.vehicle.bodyType && (
                  <span className="text-slate-500">· מרכב: {lookupResult.vehicle.bodyType}</span>
                )}
                {lookupResult.vehicle.drivetrain && (
                  <span className="text-slate-500">· הנעה: {lookupResult.vehicle.drivetrain}</span>
                )}
              </div>
            </div>

            {/* Remaining missing fields guidance */}
            {activeMissingFields.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    נשאר להשלים ידנית ({activeMissingFields.length} שדות):
                  </span>
                  <span className="text-[11px] text-slate-500">לחץ על שדה כדי לעבור אליו ישירות</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeMissingFields.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => focusField(f.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        f.required
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{f.label}</span>
                      {f.required && <span className="text-red-600">*</span>}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>כל השדות החסרים הושלמו! ניתן לשמור ולהוסיף את הרכב למאגר.</span>
              </div>
            )}

            {completedMissingFields.length > 0 && activeMissingFields.length > 0 && (
              <p className="text-[11px] text-emerald-700">
                הושלמו מתוך החסרים: {completedMissingFields.map((f) => f.label).join(' · ')}
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">{error}</div>
      )}
      {successMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{successMsg}</div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        {/* Public Catalog Fields */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <h3 className="text-base font-bold font-display text-slate-900 border-b border-slate-100 pb-3">
            מפרט רכב ציבורי (מוצג באתר הלקוחות)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label htmlFor="field-make" className="text-xs font-semibold text-slate-700 block">
                יצרן *{renderFieldStatusTag('make')}
              </label>
              <input
                id="field-make"
                type="text"
                required
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="מרצדס / ב.מ.וו / אאודי"
                className={getFieldClass('make')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-model" className="text-xs font-semibold text-slate-700 block">
                דגם *{renderFieldStatusTag('model')}
              </label>
              <input
                id="field-model"
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className={getFieldClass('model')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-trim" className="text-xs font-semibold text-slate-700 block">
                רמת גימור / תת-דגם{renderFieldStatusTag('trim')}
              </label>
              <input
                id="field-trim"
                type="text"
                value={trim}
                onChange={(e) => setTrim(e.target.value)}
                className={getFieldClass('trim')}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="field-year" className="text-xs font-semibold text-slate-700 block">
                שנתון *{renderFieldStatusTag('year')}
              </label>
              <input
                id="field-year"
                type="number"
                required
                min={1970}
                max={2035}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className={getFieldClass('year', 'tabular-nums')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-price" className="text-xs font-semibold text-slate-700 block">
                מחיר תצוגה ללקוח (₪) *{renderFieldStatusTag('price')}
              </label>
              <input
                id="field-price"
                type="number"
                required
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="לדוגמה: 149000"
                className={getFieldClass('price', 'tabular-nums')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-mileage" className="text-xs font-semibold text-slate-700 block">
                קילומטראז׳ *{renderFieldStatusTag('mileage')}
              </label>
              <input
                id="field-mileage"
                type="number"
                required
                min={0}
                value={mileage}
                onChange={(e) => setMileage(e.target.value)}
                placeholder="לדוגמה: 45000"
                className={getFieldClass('mileage', 'tabular-nums')}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="field-hand" className="text-xs font-semibold text-slate-700 block">
                יד *{renderFieldStatusTag('hand')}
              </label>
              <input
                id="field-hand"
                type="number"
                required
                min={0}
                max={20}
                value={hand}
                onChange={(e) => setHand(e.target.value)}
                placeholder="1"
                className={getFieldClass('hand', 'tabular-nums')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-transmission" className="text-xs font-semibold text-slate-700 block">
                תיבת הילוכים *{renderFieldStatusTag('transmission')}
              </label>
              <select
                id="field-transmission"
                value={transmission}
                onChange={(e) => setTransmission(e.target.value as TransmissionType)}
                className={getFieldClass('transmission', 'bg-white')}
              >
                <option value="אוטומטית">אוטומטית</option>
                <option value="רובוטית">רובוטית</option>
                <option value="חשמלית">חשמלית</option>
                <option value="ידנית">ידנית</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="field-fuelType" className="text-xs font-semibold text-slate-700 block">
                סוג דלק *{renderFieldStatusTag('fuelType')}
              </label>
              <select
                id="field-fuelType"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as FuelType)}
                className={getFieldClass('fuelType', 'bg-white')}
              >
                <option value="בנזין">בנזין</option>
                <option value="היברידי">היברידי</option>
                <option value="פלאג-אין">פלאג-אין</option>
                <option value="חשמלי">חשמלי</option>
                <option value="דיזל">דיזל</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="field-engineVolume" className="text-xs font-semibold text-slate-700 block">
                נפח מנוע{renderFieldStatusTag('engineVolume')}
              </label>
              <input
                id="field-engineVolume"
                type="text"
                value={engineVolume}
                onChange={(e) => setEngineVolume(e.target.value)}
                placeholder="2,000 סמ״ק"
                className={getFieldClass('engineVolume')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-horsepower" className="text-xs font-semibold text-slate-700 block">
                כוח סוס{renderFieldStatusTag('horsepower')}
              </label>
              <input
                id="field-horsepower"
                type="number"
                value={horsepower}
                onChange={(e) => setHorsepower(e.target.value)}
                placeholder="245"
                className={getFieldClass('horsepower', 'tabular-nums')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-color" className="text-xs font-semibold text-slate-700 block">
                צבע{renderFieldStatusTag('color')}
              </label>
              <input
                id="field-color"
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className={getFieldClass('color')}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="field-ownershipType" className="text-xs font-semibold text-slate-700 block">
                בעלות קודמת{renderFieldStatusTag('ownershipType')}
              </label>
              <select
                id="field-ownershipType"
                value={ownershipType}
                onChange={(e) => setOwnershipType(e.target.value as OwnershipType)}
                className={getFieldClass('ownershipType', 'bg-white')}
              >
                <option value="פרטית">פרטית</option>
                <option value="ליסינג">ליסינג</option>
                <option value="חברה">חברה</option>
                <option value="השכרה">השכרה</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="field-testUntil" className="text-xs font-semibold text-slate-700 block">
                טסט עד{renderFieldStatusTag('testUntil')}
              </label>
              <input
                id="field-testUntil"
                type="text"
                value={testUntil}
                onChange={(e) => setTestUntil(e.target.value)}
                placeholder="08/2027"
                className={getFieldClass('testUntil')}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="field-status" className="text-xs font-semibold text-slate-700 block">
                סטטוס מכירה
              </label>
              <select
                id="field-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="available">זמין למכירה</option>
                <option value="reserved">שמור</option>
                <option value="sold">נמכר</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="field-description" className="text-xs font-semibold text-slate-700 block">
              תיאור ותוספות
            </label>
            <textarea
              id="field-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="rounded accent-emerald-600"
            />
            הצג כרכב מוביל בעמוד הבית
          </label>
        </div>

        {/* Vehicle Photos (Available immediately during Creation & Editing) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingImages(true);
          }}
          onDragLeave={() => setIsDraggingImages(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingImages(false);
            void handleImageUpload(e.dataTransfer.files);
          }}
          className={`bg-white rounded-xl border p-6 space-y-4 transition-colors ${
            isDraggingImages ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold font-display text-slate-900">תמונות הרכב</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEdit
                  ? 'העלה תמונות מהמחשב/נייד או הדבק קישור לתמונה — התמונות נשמרות אוטומטית.'
                  : 'ניתן לצרף תמונות כבר עכשיו; הן יישמרו אוטומטית עם שמירת הרכב במלאי.'}
              </p>
            </div>
            <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              העלה תמונות מהמכשיר
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleImageUpload(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {imageError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{imageError}</span>
            </div>
          )}

          {imageSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{imageSuccess}</span>
            </div>
          )}

          {uploadPercent !== null && (
            <div className="space-y-1">
              <div className="text-xs text-emerald-700 font-semibold">מעבד ומעלה תמונה... {uploadPercent}%</div>
              <div className="h-1.5 rounded bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-600 transition-all" style={{ width: `${uploadPercent}%` }} />
              </div>
            </div>
          )}

          {/* Optional External Image URL Input */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="url"
                dir="ltr"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddImageByUrl();
                  }
                }}
                placeholder="או הדבק קישור לתמונה (https://...)"
                className="w-full pr-9 pl-3 py-2 rounded-lg border border-slate-200 text-xs text-right focus:outline-none focus:border-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleAddImageByUrl()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              הוסף קישור
            </button>
          </div>

          {(isEdit ? images.length === 0 : pendingImages.length === 0) ? (
            <label className="block border-2 border-dashed border-slate-200 hover:border-emerald-400 rounded-xl py-8 px-4 text-center cursor-pointer transition-colors">
              <ImagePlus className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">לחץ כאן לבחירת תמונות או גרור תמונות לכאן</p>
              <p className="text-[11px] text-slate-400 mt-1">JPG, PNG, WebP — מותאם אוטומטית מהמחשב והנייד</p>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleImageUpload(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {isEdit
                ? images.map((img) => (
                    <div key={img.id} className="relative group rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
                      <img src={img.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/75 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => void handleSetPrimaryImage(img)}
                          className={`text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            img.isPrimary ? 'text-amber-400' : 'text-white hover:text-amber-300'
                          }`}
                        >
                          <Star className="w-3 h-3 fill-current" />
                          {img.isPrimary ? 'ראשית' : 'קבע כראשית'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteImage(img)}
                          className="text-red-400 hover:text-red-300 cursor-pointer"
                          title="מחק תמונה"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                : pendingImages.map((img) => (
                    <div key={img.tempId} className="relative group rounded-lg overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
                      <img src={img.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/75 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleSetPendingPrimary(img.tempId)}
                          className={`text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            img.isPrimary ? 'text-amber-400' : 'text-white hover:text-amber-300'
                          }`}
                        >
                          <Star className="w-3 h-3 fill-current" />
                          {img.isPrimary ? 'ראשית' : 'קבע כראשית'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePendingImage(img.tempId)}
                          className="text-red-400 hover:text-red-300 cursor-pointer"
                          title="הסר תמונה"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
            </div>
          )}
        </div>

        {/* Private Business Financials (Authorized Only) */}
        {canViewProfit && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <Lock className="w-4 h-4 text-emerald-600" />
                <h3 className="text-base font-bold font-display">נתונים עסקיים חסויים (למורשים בלבד)</h3>
              </div>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                רווח צפוי: {formatCurrencyILS(numericPrice - numericPurchase - totalExpenses)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="field-purchasePrice" className="text-xs font-semibold text-slate-700 block">
                  מחיר קנייה (₪){renderFieldStatusTag('purchasePrice')}
                </label>
                <input
                  id="field-purchasePrice"
                  type="number"
                  min={0}
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0"
                  className={getFieldClass('purchasePrice', 'tabular-nums')}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">סך הוצאות השבחה (₪)</label>
                <input
                  type="number"
                  min={0}
                  value={totalExpenses}
                  onChange={(e) => setTotalExpenses(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">יעד רווח (₪)</label>
                <input
                  type="number"
                  value={targetProfit}
                  onChange={(e) => setTargetProfit(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="field-licensePlate" className="text-xs font-semibold text-slate-700 block">
                  מספר רישוי (פנימי){renderFieldStatusTag('licensePlate')}
                </label>
                <input
                  id="field-licensePlate"
                  type="text"
                  dir="ltr"
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                  className={getFieldClass('licensePlate', 'font-mono tabular-nums text-right')}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">תאריך רכישה</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">שם ספק / מקור רכישה</label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">הערות הנהלה פנימיות</label>
              <textarea
                rows={2}
                value={privateNotes}
                onChange={(e) => setPrivateNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'שומר...' : isEdit ? 'שמור שינויים' : 'שמור והוסף רכב למלאי'}
          </button>
        </div>
      </form>

      {/* Vehicle Expenses Tracker (Available once vehicle exists) */}
      {isEdit && id && canViewProfit && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 className="text-base font-bold font-display text-slate-900">הוצאות השבחה לרכב</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={newExpCategory}
              onChange={(e) => setNewExpCategory(e.target.value as ExpenseCategory)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
            >
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="סכום (₪)"
              value={newExpAmount}
              onChange={(e) => setNewExpAmount(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs tabular-nums"
            />
            <button
              type="button"
              onClick={() => void handleAddExpense()}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              הוסף הוצאה
            </button>
          </div>
          <input
            type="text"
            placeholder="פירוט הוצאה (מוסך, פחחות, טסט...)"
            value={newExpDesc}
            onChange={(e) => setNewExpDesc(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
          />

          {expenses.length === 0 ? (
            <p className="text-xs text-slate-500">אין הוצאות רשומות לרכב זה.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <div key={exp.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{exp.description}</p>
                    <p className="text-slate-500">
                      {EXPENSE_CATEGORY_LABELS[exp.category]} · {exp.expenseDate}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">{formatCurrencyILS(exp.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isEdit && id && (
        <VehicleSocialAdModal
          vehicle={{
            id,
            make: make.trim(),
            model: model.trim(),
            trim: trim.trim() || undefined,
            year: Number(year || new Date().getFullYear()),
            price: Number(price || 0),
            mileage: Number(mileage || 0),
            hand: Number(hand || 1),
            engineVolume: engineVolume.trim() || undefined,
            horsepower: horsepower ? Number(horsepower) : undefined,
            transmission,
            fuelType,
            color: color.trim() || undefined,
            testUntil: testUntil.trim() || undefined,
            ownershipType,
            description: description.trim() || undefined,
            mainImageUrl: images.find((i) => i.isPrimary)?.url || images[0]?.url,
            status,
            featured,
            createdBy: '',
          }}
          images={images}
          isOpen={adModalOpen}
          onClose={() => setAdModalOpen(false)}
        />
      )}
    </div>
  );
}

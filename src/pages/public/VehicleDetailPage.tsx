import { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ArrowRight, CarFront, Landmark, ArrowLeftRight, Phone, MessageCircle } from 'lucide-react';
import { fetchVehicleById, fetchVehicleImages } from '../../services/firestoreService';
import { InquiryForm } from '../../components/InquiryForm';
import { useSiteSettings } from '../../contexts/SiteSettingsContext';
import {
  Vehicle,
  VehicleImage,
  LeadSource,
  VEHICLE_STATUS_LABELS,
  formatCurrencyILS,
  formatNumber,
  formatIsraeliWhatsAppUrl,
  formatPhoneTelHref,
} from '../../types/mdrive';

const ALLOWED_ATTRIBUTION_SOURCES: ReadonlySet<string> = new Set([
  'facebook_marketplace',
  'instagram',
  'facebook',
  'campaign',
]);

export function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { contactSettings } = useSiteSettings();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [images, setImages] = useState<VehicleImage[]>([]);
  const [activeImageUrl, setActiveImageUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const rawSource = searchParams.get('src') || '';
  const attributedSource: LeadSource = ALLOWED_ATTRIBUTION_SOURCES.has(rawSource)
    ? (rawSource as LeadSource)
    : 'vehicle_inquiry';
  const attributedPublicationId = searchParams.get('pub') || undefined;

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([fetchVehicleById(id), fetchVehicleImages(id)])
      .then(([veh, imgs]) => {
        if (!active) return;
        setVehicle(veh);
        setImages(imgs);
        const primary = imgs.find((i) => i.isPrimary)?.url || imgs[0]?.url || veh?.mainImageUrl || '';
        setActiveImageUrl(primary);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('לא הצלחנו להתחבר למסד הנתונים כרגע. בדוק את חיבור האינטרנט ונסה שוב.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, retryTick]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-8 w-40 bg-zinc-900 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-96 bg-zinc-900 rounded-xl animate-pulse" />
          <div className="lg:col-span-5 h-96 bg-zinc-900 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <CarFront className="w-12 h-12 text-amber-500 mx-auto" />
        <h1 className="text-2xl font-bold font-display text-white">שגיאה בטעינת פרטי הרכב</h1>
        <p className="text-sm text-zinc-400">{loadError}</p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
          >
            נסה שוב
          </button>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-zinc-200 text-sm font-semibold"
          >
            <ArrowRight className="w-4 h-4" />
            חזרה למלאי הרכבים
          </Link>
        </div>
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <CarFront className="w-12 h-12 text-zinc-600 mx-auto" />
        <h1 className="text-2xl font-bold font-display text-white">הרכב המבוקש לא נמצא</h1>
        <p className="text-sm text-zinc-400">ייתכן שהרכב נמכר או הוסר מהמלאי.</p>
        <Link
          to="/inventory"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
        >
          <ArrowRight className="w-4 h-4" />
          חזרה למלאי הרכבים
        </Link>
      </div>
    );
  }

  const galleryUrls = Array.from(
    new Set([
      ...(vehicle.mainImageUrl ? [vehicle.mainImageUrl] : []),
      ...images.map((i) => i.url),
    ])
  );

  const vehicleFullTitle = `${vehicle.make} ${vehicle.model} ${vehicle.trim || ''} (${vehicle.year})`.trim();

  const specs = [
    { label: 'יצרן', value: vehicle.make },
    { label: 'דגם', value: `${vehicle.model}${vehicle.trim ? ` ${vehicle.trim}` : ''}` },
    { label: 'שנת ייצור', value: String(vehicle.year) },
    { label: 'קילומטראז׳', value: `${formatNumber(vehicle.mileage)} ק״מ` },
    { label: 'יד', value: `יד ${vehicle.hand}` },
    { label: 'תיבת הילוכים', value: vehicle.transmission },
    { label: 'סוג דלק', value: vehicle.fuelType },
    { label: 'נפח מנוע', value: vehicle.engineVolume || '—' },
    { label: 'הספק', value: vehicle.horsepower ? `${vehicle.horsepower} כ״ס` : '—' },
    { label: 'צבע', value: vehicle.color || '—' },
    { label: 'בעלות קודמת', value: vehicle.ownershipType || '—' },
    { label: 'טסט עד', value: vehicle.testUntil || '—' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/inventory"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          חזרה למלאי הרכבים
        </Link>
        <span className="text-xs font-semibold text-emerald-400">
          סטטוס: {VEHICLE_STATUS_LABELS[vehicle.status]}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Right Gallery & Technical Specs */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
            <div className="aspect-[16/10] w-full bg-zinc-950">
              {activeImageUrl ? (
                <img
                  src={activeImageUrl}
                  alt={vehicleFullTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 gap-2">
                  <CarFront className="w-12 h-12" />
                  <span className="text-sm">{vehicleFullTitle}</span>
                </div>
              )}
            </div>
            {galleryUrls.length > 1 && (
              <div className="p-3 border-t border-zinc-800 flex items-center gap-2 overflow-x-auto">
                {galleryUrls.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setActiveImageUrl(url)}
                    className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                      activeImageUrl === url ? 'border-emerald-500' : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5">
            <h2 className="text-xl font-bold font-display text-white">מפרט טכני מלא</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6">
              {specs.map((item) => (
                <div key={item.label} className="space-y-1 border-b border-zinc-800/70 pb-3">
                  <p className="text-xs text-zinc-400">{item.label}</p>
                  <p className="text-sm font-semibold text-white tabular-nums">{item.value}</p>
                </div>
              ))}
            </div>

            {vehicle.description && (
              <div className="pt-2 space-y-2">
                <h3 className="text-sm font-semibold text-zinc-200">תיאור ותוספות</h3>
                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{vehicle.description}</p>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action & Inquiry Module */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-5">
            <div className="space-y-2 border-b border-zinc-800 pb-5">
              <p className="text-xs font-medium text-zinc-400">{vehicle.make} · שנת {vehicle.year}</p>
              <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-white">
                {vehicle.model} {vehicle.trim || ''}
              </h1>
              <div className="flex items-baseline justify-between pt-2">
                <span className="text-xs text-zinc-400">מחיר מבוקש</span>
                <span className="text-3xl font-extrabold text-emerald-400 tabular-nums">
                  {formatCurrencyILS(vehicle.price)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Link
                to={`/financing?vehicleId=${vehicle.id}`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 hover:border-emerald-500 text-xs font-semibold text-zinc-100 transition-colors"
              >
                <Landmark className="w-4 h-4 text-emerald-400" />
                בקשת מימון לרכב
              </Link>
              <Link
                to={`/trade-in?vehicleId=${vehicle.id}`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 hover:border-emerald-500 text-xs font-semibold text-zinc-100 transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
                טרייד-אין לרכב זה
              </Link>
              {formatPhoneTelHref(contactSettings.phone) && (
                <a
                  href={formatPhoneTelHref(contactSettings.phone)}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 hover:border-emerald-500 text-xs font-semibold text-zinc-100 transition-colors"
                >
                  <Phone className="w-4 h-4 text-emerald-400" />
                  חיוג לאולם
                </a>
              )}
              {contactSettings.whatsappPhone && (
                <a
                  href={formatIsraeliWhatsAppUrl(
                    contactSettings.whatsappPhone,
                    `שלום M DRIVE, אני מתעניין ברכב ${vehicleFullTitle}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 hover:border-emerald-500 text-xs font-semibold text-zinc-100 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  הודעת WhatsApp
                </a>
              )}
            </div>

            <div className="pt-2 border-t border-zinc-800">
              <InquiryForm
                vehicleId={vehicle.id}
                vehicleTitle={vehicleFullTitle}
                source={attributedSource}
                publicationId={attributedPublicationId}
                title="מעוניינים ברכב הזה?"
                subtitle="השאירו פרטים לתיאום נסיעת מבחן ובדיקה באולם התצוגה"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

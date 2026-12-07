import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Send,
  Store,
  Instagram,
  Share2,
  Link2,
  Wand2,
  Chrome,
} from 'lucide-react';
import {
  generateVehicleAdWithAi,
  getMetaStatus,
  publishMetaPost,
  type MetaStatusResponse,
} from '../../lib/api';
import {
  buildStructuredVehicleAd,
  downloadMarketplaceExtensionZip,
} from '../../lib/marketplaceExtensionZip';
import { createPublication, fetchVehicleImages } from '../../services/firestoreService';
import { useSiteSettings } from '../../contexts/SiteSettingsContext';
import {
  Vehicle,
  VehicleImage,
  formatCurrencyILS,
  formatNumber,
} from '../../types/mdrive';

interface VehicleSocialAdModalProps {
  vehicle: Vehicle | null;
  images?: VehicleImage[];
  isOpen: boolean;
  onClose: () => void;
  onPublicationSaved?: () => void;
}

type AdTab = 'facebook_marketplace' | 'instagram' | 'facebook';

const AD_TONES = [
  'יוקרתי ומכובד',
  'מכירתי ודחוף',
  'אמין ומשפחתי',
  'דגש על מימון וטרייד-אין',
];

export function VehicleSocialAdModal({
  vehicle,
  images: initialImages,
  isOpen,
  onClose,
  onPublicationSaved,
}: VehicleSocialAdModalProps) {
  const { contactSettings } = useSiteSettings();

  const [activeTab, setActiveTab] = useState<AdTab>('facebook_marketplace');
  const [tone, setTone] = useState<string>(AD_TONES[0]);
  const [images, setImages] = useState<VehicleImage[]>(initialImages || []);
  const [metaStatus, setMetaStatus] = useState<MetaStatusResponse | null>(null);
  const [extensionReady, setExtensionReady] = useState(false);
  const [showExtGuide, setShowExtGuide] = useState(false);

  const [marketplaceTitle, setMarketplaceTitle] = useState('');
  const [marketplaceDescription, setMarketplaceDescription] = useState('');
  const [instagramCaption, setInstagramCaption] = useState('');
  const [facebookPostText, setFacebookPostText] = useState('');

  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savingTracking, setSavingTracking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [savedPubId, setSavedPubId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Detect M DRIVE Chrome Extension bridge on this page
  useEffect(() => {
    if (!isOpen) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'MDRIVE_EXTENSION_READY' || event.data.type === 'MDRIVE_EXTENSION_ACK') {
        setExtensionReady(true);
      }
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'MDRIVE_PING_EXTENSION' }, '*');
    return () => window.removeEventListener('message', onMessage);
  }, [isOpen]);

  const buildTrackedUrl = useCallback(
    (src: AdTab, pubId?: string | null) => {
      if (!vehicle) return '';
      const base = `${window.location.origin}/vehicles/${vehicle.id}?src=${src}`;
      return pubId ? `${base}&pub=${encodeURIComponent(pubId)}` : base;
    },
    [vehicle]
  );

  // Immediately pre-fill clean free structured ad copy whenever modal opens or tone changes
  const applyFreeTemplate = useCallback(
    (selectedTone: string) => {
      if (!vehicle) return;
      const built = buildStructuredVehicleAd(
        vehicle,
        contactSettings,
        window.location.origin,
        selectedTone
      );
      setMarketplaceTitle(built.marketplaceTitle);
      setMarketplaceDescription(built.marketplaceDescription);
      setInstagramCaption(built.instagramCaption);
      setFacebookPostText(built.facebookPostText);
    },
    [vehicle, contactSettings]
  );

  useEffect(() => {
    if (!isOpen || !vehicle) return;
    let active = true;
    setError(null);
    setSuccessMsg(null);
    setSavedPubId(null);
    applyFreeTemplate(tone);

    if (initialImages && initialImages.length > 0) {
      setImages(initialImages);
    } else {
      fetchVehicleImages(vehicle.id)
        .then((imgs) => {
          if (active) setImages(imgs);
        })
        .catch(() => {
          if (active) setImages([]);
        });
    }

    getMetaStatus()
      .then((status) => {
        if (active) setMetaStatus(status);
      })
      .catch(() => {
        if (active) setMetaStatus(null);
      });

    return () => {
      active = false;
    };
  }, [isOpen, vehicle?.id, initialImages]);

  if (!isOpen || !vehicle) return null;

  const primaryImageUrl =
    images.find((i) => i.isPrimary)?.url ||
    images[0]?.url ||
    vehicle.mainImageUrl ||
    '';

  const handleToneChange = (nextTone: string) => {
    setTone(nextTone);
    applyFreeTemplate(nextTone);
  };

  const handleGenerateAi = async () => {
    setError(null);
    setSuccessMsg(null);
    setGenerating(true);
    try {
      const trackedUrl = buildTrackedUrl(activeTab, savedPubId);
      const res = await generateVehicleAdWithAi({
        make: vehicle.make,
        model: vehicle.model,
        trim: vehicle.trim,
        year: vehicle.year,
        price: vehicle.price,
        mileage: vehicle.mileage,
        hand: vehicle.hand,
        engineVolume: vehicle.engineVolume,
        horsepower: vehicle.horsepower,
        transmission: vehicle.transmission,
        fuelType: vehicle.fuelType,
        color: vehicle.color,
        ownershipType: vehicle.ownershipType,
        testUntil: vehicle.testUntil,
        description: vehicle.description,
        tone,
        showroomName: contactSettings.showroomName,
        phone: contactSettings.whatsappPhone || contactSettings.phone,
        vehicleUrl: trackedUrl,
      });

      setMarketplaceTitle(res.marketplaceTitle);
      setMarketplaceDescription(res.marketplaceDescription);
      setInstagramCaption(res.instagramCaption);
      setFacebookPostText(res.facebookPostText);
      setSuccessMsg('נוסח המודעה שודרג בהצלחה באמצעות AI!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שירות ה-AI אינו זמין כרגע; הנוסח המובנה כבר מוכן לפרסום.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('לא ניתן היה להעתיק ללוח. סמן והעתק ידנית.');
    }
  };

  const handleDownloadPrimaryPhoto = () => {
    if (!primaryImageUrl) {
      setError('לרכב זה אין תמונה עדיין. הוסף תמונה בכרטיס הרכב תחילה.');
      return;
    }
    const link = document.createElement('a');
    link.href = primaryImageUrl;
    link.download = `${vehicle.make}-${vehicle.model}-${vehicle.year}.jpg`.replace(/\s+/g, '-');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveTracking = async (channel: AdTab) => {
    const copyMap: Record<AdTab, string> = {
      facebook_marketplace: marketplaceDescription,
      instagram: instagramCaption,
      facebook: facebookPostText,
    };
    const titlePrefix =
      channel === 'facebook_marketplace'
        ? marketplaceTitle || `${vehicle.make} ${vehicle.model} ${vehicle.year}`
        : `${vehicle.make} ${vehicle.model} ${vehicle.year} - ${
            channel === 'instagram' ? 'אינסטגרם' : 'פייסבוק'
          }`;

    setError(null);
    setSavingTracking(true);
    try {
      const pubId = await createPublication({
        vehicleId: vehicle.id,
        vehicleTitle: `${vehicle.make} ${vehicle.model} (${vehicle.year})`,
        title: titlePrefix.slice(0, 140),
        channel,
        adCopy: (copyMap[channel] || '').slice(0, 4000) || undefined,
        budget: 0,
        leadsCount: 0,
        status: 'active',
        startDate: new Date().toISOString().slice(0, 10),
        externalUrl: buildTrackedUrl(channel),
        aiTone: tone,
      });
      setSavedPubId(pubId);
      onPublicationSaved?.();
      return pubId;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירת המודעה למעקב.');
      return null;
    } finally {
      setSavingTracking(false);
    }
  };

  const handleLaunchMarketplaceAutofill = () => {
    const trackedUrl = buildTrackedUrl('facebook_marketplace', savedPubId);
    const fullDescription = marketplaceDescription.trim();

    window.postMessage(
      {
        type: 'MDRIVE_PREPARE_MARKETPLACE_AD',
        payload: {
          vehicleId: vehicle.id,
          make: vehicle.make,
          model: vehicle.model,
          trim: vehicle.trim || '',
          year: vehicle.year,
          price: vehicle.price,
          mileage: vehicle.mileage,
          hand: vehicle.hand,
          fuelType: vehicle.fuelType,
          transmission: vehicle.transmission,
          color: vehicle.color || '',
          title: marketplaceTitle,
          description: fullDescription,
          imageUrl: primaryImageUrl,
          trackedUrl,
        },
      },
      '*'
    );

    if (fullDescription) {
      navigator.clipboard.writeText(fullDescription).catch(() => {});
    }

    if (!savedPubId) {
      void handleSaveTracking('facebook_marketplace');
    }

    setSuccessMsg(
      extensionReady
        ? 'כל פרטי הרכב, המחיר, הק״מ ותיאור המודעה נשלחו למילוי אוטומטי בטופס Facebook Marketplace!'
        : 'דף יצירת המודעה ב-Marketplace נפתח והתיאור הועתק אוטומטית ללוח להדבקה מיידית (חינם, ללא Meta API).'
    );
  };

  const handleLaunchSocialCopy = (channel: 'instagram' | 'facebook') => {
    const text = channel === 'instagram' ? instagramCaption.trim() : facebookPostText.trim();
    if (text) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (!savedPubId) {
      void handleSaveTracking(channel);
    }
    setSuccessMsg(
      channel === 'instagram'
        ? 'הכיתוב וההאשטאגים הועתקו ללוח ואינסטגרם נפתח. כל לחיצה על הקישור בפוסט תירשם אוטומטית בלידים!'
        : 'נוסח הפוסט הועתק ללוח ופייסבוק נפתח. פניות מהקישור יירשמו אוטומטית בלידים!'
    );
  };

  const handlePublishDirect = async (target: 'instagram' | 'facebook') => {
    const caption = target === 'instagram' ? instagramCaption : facebookPostText;
    if (!caption.trim()) {
      setError('נוסח המודעה ריק.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setPublishing(true);
    try {
      const trackedUrl = buildTrackedUrl(target, savedPubId);
      const result = await publishMetaPost({
        target,
        caption: caption.trim(),
        imageUrl: primaryImageUrl || undefined,
        link: trackedUrl,
      });

      const pubId = await createPublication({
        vehicleId: vehicle.id,
        vehicleTitle: `${vehicle.make} ${vehicle.model} (${vehicle.year})`,
        title: `${vehicle.make} ${vehicle.model} ${vehicle.year} (${
          target === 'instagram' ? 'אינסטגרם' : 'פייסבוק'
        })`.slice(0, 140),
        channel: target,
        adCopy: caption.trim().slice(0, 4000),
        budget: 0,
        leadsCount: 0,
        status: 'active',
        startDate: new Date().toISOString().slice(0, 10),
        externalPostId: result.postId,
        externalUrl: result.permalink || trackedUrl,
        aiTone: tone,
      });

      setSavedPubId(pubId);
      setSuccessMsg(
        target === 'instagram'
          ? 'הפוסט פורסם ישירות לאינסטגרם ונרשם במעקב הפניות!'
          : 'הפוסט פורסם ישירות בעמוד הפייסבוק ונרשם במעקב הפניות!'
      );
      onPublicationSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בפרסום.');
    } finally {
      setPublishing(false);
    }
  };

  const trackedUrlForTab = buildTrackedUrl(activeTab, savedPubId);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div
        dir="rtl"
        className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-6"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold font-display truncate">
                יצירת מודעה למרקטפלייס ואינסטגרם (100% חינם, ללא Meta API)
              </h3>
              <p className="text-xs text-slate-300 truncate">
                {vehicle.make} {vehicle.model} {vehicle.trim || ''} · {vehicle.year} ·{' '}
                {formatCurrencyILS(vehicle.price)} · {formatNumber(vehicle.mileage)} ק״מ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Tone Selector & Optional AI Rewrite */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <label className="text-xs font-semibold text-slate-700">סגנון מודעה מוכנה:</label>
              <select
                value={tone}
                onChange={(e) => handleToneChange(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
              >
                {AD_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateAi()}
              disabled={generating}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  משדרג ניסוח...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  שדרג ניסוח עם AI (אופציונלי)
                </>
              )}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Channel Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('facebook_marketplace')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'facebook_marketplace'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Facebook Marketplace
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('instagram')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'instagram'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Instagram className="w-3.5 h-3.5" />
              Instagram
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('facebook')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'facebook'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              פוסט פייסבוק
            </button>
          </div>

          {/* Tab 1: Facebook Marketplace with Free Chrome Extension Auto-Fill */}
          {activeTab === 'facebook_marketplace' && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  extensionReady
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <Chrome className="w-4 h-4 shrink-0 text-emerald-600" />
                    {extensionReady ? (
                      <span>
                        תוסף המילוי האוטומטי פעיל! לחיצה על הכפתור הירוק למטה תמלא אוטומטית את כל השדות בתוך טופס המרקטפלייס בפייסבוק (חינם לגמרי).
                      </span>
                    ) : (
                      <span>
                        רוצה שהכפתור יקליד אוטומטית את השנה, היצרן, הדגם, המחיר, הק״מ, התמונה והתיאור ישירות לתוך פייסבוק (בחינם וללא API)? התקן פעם אחת את התוסף של M DRIVE:
                      </span>
                    )}
                  </div>
                  {!extensionReady && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={downloadMarketplaceExtensionZip}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        הורד תוסף (חינם)
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowExtGuide((v) => !v)}
                        className="text-xs font-bold underline cursor-pointer"
                      >
                        איך מתקינים?
                      </button>
                    </div>
                  )}
                </div>

                {showExtGuide && !extensionReady && (
                  <ol className="list-decimal list-inside space-y-1 text-[11px] pt-1 border-t border-slate-200">
                    <li>לחץ על &quot;הורד תוסף (חינם)&quot; וחלץ את התיקייה מה-ZIP במחשב.</li>
                    <li>
                      פתח בכרום את <code className="font-mono bg-white px-1 rounded" dir="ltr">chrome://extensions</code> והדלק למעלה <strong>מצב מפתח (Developer mode)</strong>.
                    </li>
                    <li>לחץ על <strong>טען תוסף לא ארוז (Load unpacked)</strong> ובחר את התיקייה שחילצת.</li>
                  </ol>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">כותרת למודעת מרקטפלייס</label>
                  <button
                    type="button"
                    onClick={() => void handleCopy('mp_title', marketplaceTitle)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    {copiedKey === 'mp_title' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'mp_title' ? 'הועתק' : 'העתק כותרת'}
                  </button>
                </div>
                <input
                  type="text"
                  value={marketplaceTitle}
                  onChange={(e) => setMarketplaceTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    תיאור מכירתי מוכן ל-Facebook Marketplace
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopy('mp_desc', marketplaceDescription)}
                    disabled={!marketplaceDescription}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-40"
                  >
                    {copiedKey === 'mp_desc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'mp_desc' ? 'התיאור הועתק' : 'העתק תיאור'}
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={marketplaceDescription}
                  onChange={(e) => setMarketplaceDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm leading-relaxed"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-700 shrink-0">קישור מעקב חכם לפניות באתר:</span>
                  <span className="font-mono text-[11px] text-slate-500 truncate" dir="ltr">
                    {trackedUrlForTab}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('tracked_url', trackedUrlForTab)}
                  className="text-emerald-700 font-semibold shrink-0 cursor-pointer"
                >
                  {copiedKey === 'tracked_url' ? 'הועתק!' : 'העתק'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPrimaryPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    הורד תמונה
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveTracking('facebook_marketplace')}
                    disabled={savingTracking}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingTracking ? 'שומר...' : 'שמור במעקב בלבד'}
                  </button>
                </div>

                <a
                  href="https://www.facebook.com/marketplace/create/vehicle"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleLaunchMarketplaceAutofill}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <Wand2 className="w-4 h-4" />
                  {extensionReady
                    ? 'צור ומלא אוטומטית ב-Marketplace'
                    : 'העתק תיאור ופתח יצירת מודעה ב-Marketplace'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* Tab 2: Instagram (100% Free Workflow + Optional Direct API if connected) */}
          {activeTab === 'instagram' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-44 aspect-square rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-xs text-slate-400">
                  {primaryImageUrl ? (
                    <img src={primaryImageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <span>אין תמונת רכב</span>
                  )}
                </div>
                <div className="flex-1 w-full space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">כיתוב פוסט + האשטאגים לאינסטגרם</label>
                    <button
                      type="button"
                      onClick={() => void handleCopy('ig_cap', instagramCaption)}
                      disabled={!instagramCaption}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-40"
                    >
                      {copiedKey === 'ig_cap' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'ig_cap' ? 'הכיתוב הועתק' : 'העתק כיתוב'}
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    value={instagramCaption}
                    onChange={(e) => setInstagramCaption(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPrimaryPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    הורד תמונה
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveTracking('instagram')}
                    disabled={savingTracking}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    שמור במעקב
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {metaStatus?.connected && metaStatus.igAccountId && (
                    <button
                      type="button"
                      onClick={() => void handlePublishDirect('instagram')}
                      disabled={publishing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {publishing ? 'מפרסם...' : 'פרסם ישירות (API)'}
                    </button>
                  )}
                  <a
                    href="https://www.instagram.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleLaunchSocialCopy('instagram')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                  >
                    <Instagram className="w-4 h-4" />
                    העתק כיתוב ופתח אינסטגרם
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Facebook Page (100% Free Workflow) */}
          {activeTab === 'facebook' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">טקסט פוסט לפייסבוק</label>
                  <button
                    type="button"
                    onClick={() => void handleCopy('fb_post', facebookPostText)}
                    disabled={!facebookPostText}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-40"
                  >
                    {copiedKey === 'fb_post' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'fb_post' ? 'הועתק' : 'העתק פוסט'}
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={facebookPostText}
                  onChange={(e) => setFacebookPostText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPrimaryPhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    הורד תמונה
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveTracking('facebook')}
                    disabled={savingTracking}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    שמור במעקב
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {metaStatus?.connected && (
                    <button
                      type="button"
                      onClick={() => void handlePublishDirect('facebook')}
                      disabled={publishing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {publishing ? 'מפרסם...' : 'פרסם ישירות (API)'}
                    </button>
                  )}
                  <a
                    href="https://www.facebook.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleLaunchSocialCopy('facebook')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                  >
                    <Share2 className="w-4 h-4" />
                    העתק פוסט ופתח פייסבוק
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

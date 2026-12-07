import React, { useEffect, useState } from 'react';
import {
  Plus,
  Megaphone,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Settings2,
  Link2,
  Unlink,
  Instagram,
  Store,
  Chrome,
  Download,
  Trash2,
} from 'lucide-react';
import {
  fetchAllPublications,
  fetchPublicVehicles,
  fetchAllLeads,
  fetchSocialIntegration,
  saveSocialIntegration,
  importSocialInquiries,
  createPublication,
  updatePublication,
  deletePublication,
  deletePublicationsBatch,
} from '../../services/firestoreService';
import {
  getMetaStatus,
  getMetaOAuthUrl,
  disconnectMeta,
  syncMetaInquiries,
  type MetaStatusResponse,
} from '../../lib/api';
import { downloadMarketplaceExtensionZip } from '../../lib/marketplaceExtensionZip';
import { useAuth } from '../../contexts/AuthContext';
import { VehicleSocialAdModal } from '../../components/admin/VehicleSocialAdModal';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import {
  Publication,
  PublicationChannel,
  PublicationStatus,
  Vehicle,
  Lead,
  SocialIntegrationSettings,
  PUBLICATION_CHANNEL_LABELS,
  PUBLICATION_STATUS_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

export function AdminPublicationsPage() {
  const { isAdmin } = useAuth();
  const [publications, setPublications] = useState<Publication[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  // Optional Meta Business API state (collapsed unless opened or connected)
  const [metaStatus, setMetaStatus] = useState<MetaStatusResponse | null>(null);
  const [savedIntegration, setSavedIntegration] = useState<SocialIntegrationSettings | null>(null);
  const [metaBusy, setMetaBusy] = useState(false);
  const [syncingInquiries, setSyncingInquiries] = useState(false);
  const [showAdvancedMeta, setShowAdvancedMeta] = useState(false);
  const [metaBanner, setMetaBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [extensionReady, setExtensionReady] = useState(false);

  // Quick Vehicle Ad Modal
  const [quickVehicleId, setQuickVehicleId] = useState('');
  const [adModalVehicle, setAdModalVehicle] = useState<Vehicle | null>(null);

  // Manual Campaign Create state
  const [title, setTitle] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [channel, setChannel] = useState<PublicationChannel>('facebook_marketplace');
  const [budget, setBudget] = useState(0);
  const [adCopy, setAdCopy] = useState('');
  const [status, setStatus] = useState<PublicationStatus>('active');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; pub: Publication }
    | { mode: 'ended'; ids: string[] }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadMeta = async () => {
    const [statusRes, savedRes] = await Promise.all([
      getMetaStatus().catch(() => null),
      fetchSocialIntegration().catch(() => null),
    ]);
    setMetaStatus(statusRes);
    setSavedIntegration(savedRes);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [pubs, vehs, allLeads] = await Promise.all([
        fetchAllPublications(100),
        fetchPublicVehicles(80),
        fetchAllLeads(200),
      ]);
      setPublications(pubs);
      setVehicles(vehs);
      setLeads(allLeads);
      if (!quickVehicleId && vehs.length > 0) {
        setQuickVehicleId(vehs[0].id);
      }
      await loadMeta();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const onExtMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'MDRIVE_EXTENSION_READY' || event.data.type === 'MDRIVE_EXTENSION_ACK') {
        setExtensionReady(true);
      }
    };
    window.addEventListener('message', onExtMessage);
    window.postMessage({ type: 'MDRIVE_PING_EXTENSION' }, '*');
    return () => window.removeEventListener('message', onExtMessage);
  }, []);

  // Listen for optional OAuth popup completion
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const allowedOrigin =
        event.origin === window.location.origin ||
        event.origin.endsWith('.run.app') ||
        event.origin.endsWith('.vercel.app') ||
        event.origin.startsWith('http://localhost');
      if (!allowedOrigin || !event.data || typeof event.data !== 'object') return;

      const payload = event.data as {
        type?: string;
        pageId?: string;
        pageName?: string;
        igAccountId?: string;
        igUsername?: string;
        error?: string;
      };

      if (payload.type === 'META_OAUTH_SUCCESS') {
        void (async () => {
          await loadMeta();
          if (isAdmin) {
            await saveSocialIntegration({
              provider: 'meta',
              connected: true,
              pageId: payload.pageId || undefined,
              pageName: payload.pageName || undefined,
              igAccountId: payload.igAccountId || undefined,
              igUsername: payload.igUsername || undefined,
              lastSyncedAt: new Date().toISOString(),
            }).catch(() => {});
            await loadMeta();
          }
          setMetaBanner({
            type: 'success',
            text: `החיבור הצליח! עמוד: ${payload.pageName || 'Facebook'}${
              payload.igUsername ? ` · אינסטגרם: @${payload.igUsername}` : ''
            }`,
          });
          setMetaBusy(false);
        })();
      } else if (payload.type === 'META_OAUTH_ERROR') {
        setMetaBanner({
          type: 'error',
          text: payload.error || 'החיבור ל-Meta בוטל או נכשל.',
        });
        setMetaBusy(false);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isAdmin]);

  const handleConnectMeta = async () => {
    setMetaBanner(null);
    setMetaBusy(true);
    try {
      const { url } = await getMetaOAuthUrl();
      const popup = window.open(url, 'meta_oauth', 'width=640,height=740');
      if (!popup) {
        setMetaBanner({
          type: 'error',
          text: 'הדפדפן חסם את חלון ההתחברות הקופץ. אפשר חלונות קופצים ונסה שוב.',
        });
        setMetaBusy(false);
      }
    } catch (err) {
      setMetaBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'שגיאה בפתיחת חיבור Meta.',
      });
      setMetaBusy(false);
    }
  };

  const handleDisconnectMeta = async () => {
    setMetaBanner(null);
    setMetaBusy(true);
    try {
      await disconnectMeta();
      if (isAdmin) {
        await saveSocialIntegration({
          provider: 'meta',
          connected: false,
        }).catch(() => {});
      }
      await loadMeta();
      setMetaBanner({ type: 'success', text: 'החיבור ל-Facebook ו-Instagram API נותק.' });
    } catch (err) {
      setMetaBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'שגיאה בניתוק החשבון.',
      });
    } finally {
      setMetaBusy(false);
    }
  };

  const handleSyncInquiries = async () => {
    setMetaBanner(null);
    setSyncingInquiries(true);
    try {
      const syncRes = await syncMetaInquiries();
      const imported = await importSocialInquiries(syncRes.inquiries, vehicles);
      if (isAdmin && (metaStatus?.connected || savedIntegration?.connected)) {
        await saveSocialIntegration({
          provider: 'meta',
          connected: Boolean(metaStatus?.connected),
          pageId: metaStatus?.pageId || savedIntegration?.pageId,
          pageName: metaStatus?.pageName || savedIntegration?.pageName,
          igAccountId: metaStatus?.igAccountId || savedIntegration?.igAccountId,
          igUsername: metaStatus?.igUsername || savedIntegration?.igUsername,
          lastSyncedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      await load();
      if (imported.addedCount > 0) {
        setMetaBanner({
          type: 'success',
          text: `יובאו ${imported.addedCount} פניות חדשות ישירות לניהול הלידים!`,
        });
      } else {
        setMetaBanner({
          type: 'success',
          text: 'הסנכרון הושלם — לא נמצאו פניות חדשות שטרם נקלטו.',
        });
      }
    } catch (err) {
      setMetaBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'שגיאה בסנכרון פניות.',
      });
    } finally {
      setSyncingInquiries(false);
    }
  };

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedUrl(key);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const veh = vehicles.find((v) => v.id === vehicleId);
      await createPublication({
        title: title.trim(),
        vehicleId: vehicleId || undefined,
        vehicleTitle: veh ? `${veh.make} ${veh.model} (${veh.year})` : undefined,
        channel,
        adCopy: adCopy.trim() || undefined,
        budget: Number(budget || 0),
        leadsCount: 0,
        status,
        startDate,
      });
      setTitle('');
      setAdCopy('');
      setShowAdd(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (pub: Publication, updates: Partial<Publication>) => {
    await updatePublication(pub, updates);
    setPublications((prev) => prev.map((p) => (p.id === pub.id ? { ...p, ...updates } : p)));
  };

  const endedPublications = publications.filter((p) => p.status === 'ended');

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deletePublication(deleteTarget.pub.id);
        setPublications((prev) => prev.filter((p) => p.id !== deleteTarget.pub.id));
      } else {
        await deletePublicationsBatch(deleteTarget.ids);
        const removed = new Set(deleteTarget.ids);
        setPublications((prev) => prev.filter((p) => !removed.has(p.id)));
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת הפרסום.');
    } finally {
      setDeleting(false);
    }
  };

  const effectiveConnected = Boolean(metaStatus?.connected);
  const displayPageName = metaStatus?.pageName || savedIntegration?.pageName || '';
  const displayIgUser = metaStatus?.igUsername || savedIntegration?.igUsername || '';

  return (
    <div className="space-y-5">
      {/* Free-First Marketplace & Instagram Publishing Hub (Zero Meta API required) */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold font-display text-slate-900">
              פרסום אוטומטי ל-Facebook Marketplace ואינסטגרם (100% חינם, ללא צורך ב-Meta API)
            </h2>
            <p className="text-xs text-slate-500">
              בחר כל רכב מהמלאי כדי ליצור מודעה מוכנה, למלא אוטומטית את טופס המרקטפלייס דרך תוסף כרום חינמי, ולקבל פניות מקושרי הרכב ישירות לטבלת הלידים.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedMeta((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium cursor-pointer self-start lg:self-center shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {effectiveConnected ? 'Meta Business API (מחובר)' : 'חיבור Meta API מתקדם (אופציונלי)'}
          </button>
        </div>

        {/* Chrome Auto-Fill Extension Status & Free Client-Side Download */}
        <div
          className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            extensionReady
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Chrome className={`w-4 h-4 shrink-0 ${extensionReady ? 'text-emerald-600' : 'text-slate-700'}`} />
            <div>
              <p className="font-bold">
                {extensionReady
                  ? 'תוסף M DRIVE למילוי אוטומטי ב-Marketplace מחובר ופעיל'
                  : 'תוסף כרום למילוי אוטומטי ישירות ב-Facebook Marketplace (חינם, עובד מכל דומיין)'}
              </p>
              <p className="text-[11px] opacity-85">
                {extensionReady
                  ? 'לחיצה על "צור ומלא אוטומטית ב-Marketplace" מזינה ישירות את היצרן, הדגם, השנה, הק״מ, המחיר, התיאור והתמונה.'
                  : 'התקנה חד-פעמית של 30 שניות בכרום: הורד, חלץ, הדלק מצב מפתח ב-chrome://extensions ובחר Load unpacked.'}
              </p>
            </div>
          </div>
          {!extensionReady && (
            <button
              type="button"
              onClick={downloadMarketplaceExtensionZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              הורד תוסף (חינם)
            </button>
          )}
        </div>

        {/* Quick Vehicle Ad Picker */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              בחר רכב ליצירת מודעה מיידית:
            </span>
            <select
              value={quickVehicleId}
              onChange={(e) => setQuickVehicleId(e.target.value)}
              className="flex-1 max-w-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.make} {v.model} ({v.year}) — {formatCurrencyILS(v.price)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={!quickVehicleId}
            onClick={() => {
              const found = vehicles.find((v) => v.id === quickVehicleId);
              if (found) setAdModalVehicle(found);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5" />
            פתח יוצר מודעה ומילוי אוטומטי
          </button>
        </div>

        {/* Optional Collapsed Meta Business API Section */}
        {showAdvancedMeta && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-800">חיבור Meta Business API (אופציונלי בלבד)</p>
                <p className="text-slate-600">
                  שימושי רק אם יש ברשותך Meta Business App פעיל ומאושר. לפרסום רגיל במרקטפלייס ובאינסטגרם אין צורך בהגדרה זו כלל.
                </p>
                {(displayPageName || displayIgUser) && (
                  <div className="flex flex-wrap items-center gap-4 pt-1.5 text-xs text-slate-700">
                    {displayPageName && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Store className="w-3.5 h-3.5 text-blue-600" />
                        עמוד פייסבוק: <strong>{displayPageName}</strong>
                      </span>
                    )}
                    {displayIgUser && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Instagram className="w-3.5 h-3.5 text-fuchsia-600" />
                        אינסטגרם: <strong dir="ltr">@{displayIgUser}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleSyncInquiries()}
                  disabled={syncingInquiries}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${syncingInquiries ? 'animate-spin' : ''}`} />
                  {syncingInquiries ? 'מסנכרן...' : 'סנכרן תור API'}
                </button>
                {isAdmin && (
                  effectiveConnected ? (
                    <button
                      type="button"
                      onClick={() => void handleDisconnectMeta()}
                      disabled={metaBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      נתק
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleConnectMeta()}
                      disabled={metaBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                      חבר חשבון Meta API
                    </button>
                  )
                )}
              </div>
            </div>

            {metaBanner && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  metaBanner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {metaBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{metaBanner.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Valid OAuth Redirect URI</span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        'oauth',
                        metaStatus?.oauthRedirectUri || `${window.location.origin}/api/meta/oauth/callback`
                      )
                    }
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold cursor-pointer"
                  >
                    {copiedUrl === 'oauth' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    העתק
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 break-all" dir="ltr">
                  {metaStatus?.oauthRedirectUri || `${window.location.origin}/api/meta/oauth/callback`}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Webhook Callback URL</span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        'webhook',
                        metaStatus?.webhookUrl || `${window.location.origin}/api/webhooks/meta`
                      )
                    }
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold cursor-pointer"
                  >
                    {copiedUrl === 'webhook' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    העתק
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 break-all" dir="ltr">
                  {metaStatus?.webhookUrl || `${window.location.origin}/api/webhooks/meta`}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1 md:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    Meta Vehicle Catalog Feed CSV URL (אופציונלי לקטלוג Commerce Manager)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('feed', `${window.location.origin}/api/feeds/meta-vehicles.csv`)}
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold cursor-pointer"
                  >
                    {copiedUrl === 'feed' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    העתק
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 break-all" dir="ltr">
                  {`${window.location.origin}/api/feeds/meta-vehicles.csv`}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Campaign List Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">מעקב אחר קמפיינים, מודעות רכב בלוחות ורשתות חברתיות, תקציב ולידים.</p>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && endedPublications.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget({ mode: 'ended', ids: endedPublications.map((p) => p.id) });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              מחק פרסומים שהסתיימו ({endedPublications.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            פרסום / קמפיין ידני
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={(e) => void handleCreate(e)} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold font-display text-slate-900">
            <Megaphone className="w-4 h-4 text-emerald-600" />
            <span>הגדרת פרסום חדש</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">כותרת הפרסום *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="קמפיין רכבי פנאי יוקרתיים"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">ערוץ פרסום</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PublicationChannel)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PUBLICATION_CHANNEL_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">רכב מקושר (אופציונלי)</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">קמפיין כללי למגרש</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.year})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">תקציב (₪)</label>
              <input
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">תאריך התחלה</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">סטטוס</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PublicationStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PUBLICATION_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={2}
            placeholder="נוסח מודעה / טקסט שיווקי..."
            value={adCopy}
            onChange={(e) => setAdCopy(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'שומר...' : 'שמור פרסום'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען פרסומים...</div>
        ) : publications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">טרם הוגדרו פרסומים או קמפיינים.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">כותרת ונוסח</th>
                  <th className="px-4 py-3">ערוץ</th>
                  <th className="px-4 py-3">רכב מקושר</th>
                  <th className="px-4 py-3">תקציב</th>
                  <th className="px-4 py-3">לידים (אתר + ידני)</th>
                  <th className="px-4 py-3">סטטוס</th>
                  {isAdmin && <th className="px-4 py-3 text-left">מחיקה</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publications.map((pub) => {
                  const attributedCount = leads.filter((l) => l.publicationId === pub.id).length;
                  return (
                    <tr key={pub.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 max-w-xs space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{pub.title}</span>
                          {pub.externalUrl && (
                            <a
                              href={pub.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="פתח קישור מודעה"
                              className="text-emerald-600 hover:text-emerald-700 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                        {pub.adCopy && (
                          <p className="text-xs text-slate-500 line-clamp-2">{pub.adCopy}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {PUBLICATION_CHANNEL_LABELS[pub.channel]}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{pub.vehicleTitle || 'כללי'}</td>
                      <td className="px-4 py-3 text-xs font-semibold tabular-nums">
                        {formatCurrencyILS(pub.budget)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            defaultValue={pub.leadsCount}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isInteger(val) && val !== pub.leadsCount) {
                                void handleUpdate(pub, { leadsCount: val });
                              }
                            }}
                            className="w-16 px-2 py-1 rounded border border-slate-200 text-xs tabular-nums"
                          />
                          {attributedCount > 0 && (
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 tabular-nums">
                              +{attributedCount} מהאתר
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={pub.status}
                          onChange={(e) => void handleUpdate(pub, { status: e.target.value as PublicationStatus })}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                        >
                          {Object.entries(PUBLICATION_STATUS_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-left">
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({ mode: 'single', pub });
                            }}
                            title="מחק פרסום"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <VehicleSocialAdModal
        vehicle={adModalVehicle}
        isOpen={Boolean(adModalVehicle)}
        onClose={() => setAdModalVehicle(null)}
        onPublicationSaved={() => void load()}
      />

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.mode === 'ended'
            ? `מחיקת ${deleteTarget.ids.length} פרסומים שהסתיימו`
            : 'מחיקת פרסום'
        }
        description={
          deleteTarget?.mode === 'ended'
            ? `פעולה זו תמחק לצמיתות ${deleteTarget.ids.length} פרסומים וקמפיינים בסטטוס "הסתיים".`
            : deleteTarget
              ? `האם למחוק לצמיתות את הפרסום "${deleteTarget.pub.title}"?`
              : ''
        }
        busy={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}

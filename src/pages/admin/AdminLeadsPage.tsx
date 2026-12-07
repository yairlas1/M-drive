import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck,
  Search,
  MessageSquareReply,
  CheckCircle2,
  Phone,
  RefreshCw,
  PlusCircle,
  AlertCircle,
  X,
  Trash2,
} from 'lucide-react';
import {
  fetchAllLeads,
  fetchPublicVehicles,
  updateLead,
  createCustomer,
  createCrmActivity,
  importSocialInquiries,
  createManualSocialLead,
  deleteLead,
  deleteLeadsBatch,
} from '../../services/firestoreService';
import { syncMetaInquiries } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { DirectReplyModal } from '../../components/admin/DirectReplyModal';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import {
  Lead,
  LeadSource,
  LeadStatus,
  Vehicle,
  LEAD_STATUS_LABELS,
  LEAD_SOURCE_LABELS,
  formatPhoneTelHref,
} from '../../types/mdrive';

export function AdminLeadsPage() {
  const { user, profile, isAdmin } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<LeadSource | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [replyLead, setReplyLead] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; lead: Lead }
    | { mode: 'handled'; ids: string[] }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Sync & manual social lead state
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showSocialModal, setShowSocialModal] = useState(false);
  const [socialSource, setSocialSource] = useState<'facebook_marketplace' | 'instagram' | 'facebook'>('facebook_marketplace');
  const [socialName, setSocialName] = useState('');
  const [socialPhone, setSocialPhone] = useState('');
  const [socialVehicleId, setSocialVehicleId] = useState('');
  const [socialMessage, setSocialMessage] = useState('');
  const [savingSocial, setSavingSocial] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [list, vehs] = await Promise.all([fetchAllLeads(150), fetchPublicVehicles(80)]);
      setLeads(list);
      setVehicles(vehs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleStatusChange = async (lead: Lead, status: LeadStatus) => {
    await updateLead(lead, { status });
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status } : l)));
  };

  const handleConvertToCustomer = async (lead: Lead) => {
    if (lead.customerId) return;
    const customerId = await createCustomer({
      userId: lead.userId,
      fullName: lead.fullName,
      phone: lead.phone,
      email: lead.email,
      source: LEAD_SOURCE_LABELS[lead.source],
      notes: lead.message,
    });
    await updateLead(lead, { customerId, status: 'in_progress' });
    setLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, customerId, status: 'in_progress' } : l))
    );
  };

  const handleSaveReply = async (payload: { replyText: string; status: string }) => {
    if (!replyLead) return;
    const repliedAt = new Date().toISOString();
    const repliedBy = user?.uid || '';
    const repliedByName = profile?.displayName || user?.email || 'צוות M DRIVE';
    const nextStatus = payload.status as LeadStatus;

    const updates: Partial<Lead> = {
      status: nextStatus,
      staffReply: payload.replyText,
      repliedAt,
      repliedBy,
      repliedByName,
    };

    await updateLead(replyLead, updates);
    await createCrmActivity({
      leadId: replyLead.id,
      customerId: replyLead.customerId,
      type: 'note',
      summary: `תגובה לליד (${replyLead.fullName}): ${payload.replyText.slice(0, 400)}`,
      completed: true,
    });

    setLeads((prev) =>
      prev.map((l) => (l.id === replyLead.id ? { ...l, ...updates } : l))
    );
    setReplyLead((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const handleSyncMeta = async () => {
    setBanner(null);
    setSyncing(true);
    try {
      const res = await syncMetaInquiries();
      const imported = await importSocialInquiries(res.inquiries, vehicles);
      await load();
      if (imported.addedCount > 0) {
        setBanner({
          type: 'success',
          text: `יובאו ${imported.addedCount} פניות חדשות ממרקטפלייס ואינסטגרם לרשימת הלידים.`,
        });
      } else {
        setBanner({
          type: 'success',
          text: res.connected
            ? 'הסנכרון הושלם — אין פניות חדשות שטרם יובאו.'
            : 'נבדק תור ההודעות. לסנכרון אוטומטי מהחשבון העסקי חבר את Meta בעמוד הפרסומים.',
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'שגיאה בסנכרון פניות מרשתות חברתיות.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveManualSocialLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSavingSocial(true);
    try {
      const veh = vehicles.find((v) => v.id === socialVehicleId);
      await createManualSocialLead({
        fullName: socialName,
        phone: socialPhone,
        message: socialMessage,
        source: socialSource,
        vehicleId: veh?.id,
        vehicleTitle: veh ? `${veh.make} ${veh.model} (${veh.year})` : undefined,
      });
      setSocialName('');
      setSocialPhone('');
      setSocialVehicleId('');
      setSocialMessage('');
      setShowSocialModal(false);
      await load();
      setBanner({
        type: 'success',
        text: 'הפנייה מהרשת החברתית נוספה לטבלת הלידים בהצלחה.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'שגיאה בשמירת הפנייה.',
      });
    } finally {
      setSavingSocial(false);
    }
  };

  const handledLeads = leads.filter(
    (l) => l.status === 'closed_won' || l.status === 'closed_lost'
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteLead(deleteTarget.lead.id);
        setLeads((prev) => prev.filter((l) => l.id !== deleteTarget.lead.id));
        setBanner({ type: 'success', text: `הליד של ${deleteTarget.lead.fullName} נמחק בהצלחה.` });
      } else {
        const count = await deleteLeadsBatch(deleteTarget.ids);
        const removedSet = new Set(deleteTarget.ids);
        setLeads((prev) => prev.filter((l) => !removedSet.has(l.id)));
        setBanner({ type: 'success', text: `נמחקו ${count} לידים שטופלו ונסגרו.` });
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת הליד.');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = leads.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${l.fullName} ${l.phone} ${l.vehicleTitle || ''} ${l.message || ''}`.toLowerCase().includes(q);
  });

  const leadStatusOptions = Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  const getSourceStyle = (source: LeadSource) => {
    if (source === 'facebook_marketplace') {
      return 'inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold';
    }
    if (source === 'instagram') {
      return 'inline-block px-2 py-0.5 rounded bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 font-semibold';
    }
    if (source === 'facebook') {
      return 'inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold';
    }
    return 'font-medium text-slate-800';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש ליד לפי שם, טלפון או רכב..."
              className="w-full pr-9 pl-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as LeadSource | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
          >
            <option value="all">כל הערוצים</option>
            {Object.entries(LEAD_SOURCE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as LeadStatus | 'all')}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
          >
            <option value="all">כל הסטטוסים</option>
            {Object.entries(LEAD_STATUS_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && handledLeads.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget({ mode: 'handled', ids: handledLeads.map((l) => l.id) });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              נקה לידים שטופלו ({handledLeads.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSyncMeta()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'מסנכרן...' : 'סנכרן ממרקטפלייס ואינסטגרם'}
          </button>
          <button
            type="button"
            onClick={() => setShowSocialModal((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
            תעד פנייה ממרקט / אינסטגרם
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <Link to="/admin/publications" className="text-xs font-bold underline shrink-0">
            הגדרות Meta ואינסטגרם
          </Link>
        </div>
      )}

      {showSocialModal && (
        <form
          onSubmit={(e) => void handleSaveManualSocialLead(e)}
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold font-display text-slate-900">
              תיעוד מהיר של פנייה ממרקטפלייס / אינסטגרם
            </h3>
            <button
              type="button"
              onClick={() => setShowSocialModal(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">ערוץ הפנייה</label>
              <select
                value={socialSource}
                onChange={(e) =>
                  setSocialSource(e.target.value as 'facebook_marketplace' | 'instagram' | 'facebook')
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                <option value="facebook_marketplace">פייסבוק מרקטפלייס</option>
                <option value="instagram">אינסטגרם</option>
                <option value="facebook">עמוד פייסבוק</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">שם הפונה *</label>
              <input
                type="text"
                required
                value={socialName}
                onChange={(e) => setSocialName(e.target.value)}
                placeholder="שם מהפרופיל / הלקוח"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">טלפון (אם נמסר)</label>
              <input
                type="tel"
                value={socialPhone}
                onChange={(e) => setSocialPhone(e.target.value)}
                placeholder="050-0000000 או השאר ריק"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">רכב מבוקש</label>
              <select
                value={socialVehicleId}
                onChange={(e) => setSocialVehicleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
              >
                <option value="">פנייה כללית</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.year})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <textarea
            rows={2}
            value={socialMessage}
            onChange={(e) => setSocialMessage(e.target.value)}
            placeholder="תוכן ההודעה מהלקוח במרקטפלייס או באינסטגרם..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSocialModal(false)}
              className="px-4 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={savingSocial}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              {savingSocial ? 'שומר...' : 'הוסף פנייה ללידים'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען לידים...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">לא נמצאו לידים.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">פונה</th>
                  <th className="px-4 py-3">מקור ורכב</th>
                  <th className="px-4 py-3">הודעה ותגובה אחרונה</th>
                  <th className="px-4 py-3">סטטוס</th>
                  <th className="px-4 py-3 text-left">פעולות</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((lead) => {
                  const telHref = /^[\d+\-\s]{7,}$/.test(lead.phone)
                    ? formatPhoneTelHref(lead.phone)
                    : '';
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{lead.fullName}</p>
                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span>{lead.phone}</span>
                          {telHref && (
                            <a
                              href={telHref}
                              title="חייג ללקוח"
                              className="text-emerald-600 hover:text-emerald-700"
                            >
                              <Phone className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs space-y-1">
                        <span className={getSourceStyle(lead.source)}>
                          {LEAD_SOURCE_LABELS[lead.source]}
                        </span>
                        <p className="text-slate-500">{lead.vehicleTitle || 'פנייה כללית'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs max-w-xs space-y-1">
                        <p className="text-slate-600 truncate">{lead.message || '—'}</p>
                        {lead.staffReply && (
                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded px-2 py-0.5">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">תשובת צוות: {lead.staffReply}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={lead.status}
                          onChange={(e) => void handleStatusChange(lead, e.target.value as LeadStatus)}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                        >
                          {Object.entries(LEAD_STATUS_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-left">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReplyLead(lead)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquareReply className="w-3.5 h-3.5" />
                            {lead.staffReply ? 'עדכן תגובה' : 'השב ללקוח'}
                          </button>
                          {lead.customerId ? (
                            <span className="text-xs font-semibold text-emerald-600 whitespace-nowrap">
                              הומר ללקוח
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleConvertToCustomer(lead)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-xs font-medium text-slate-700 hover:text-emerald-700 cursor-pointer whitespace-nowrap"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              המר ללקוח
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({ mode: 'single', lead });
                              }}
                              title="מחק ליד"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {replyLead && (
        <DirectReplyModal
          isOpen={Boolean(replyLead)}
          onClose={() => setReplyLead(null)}
          itemType="lead"
          customerName={replyLead.fullName}
          customerPhone={replyLead.phone}
          customerEmail={replyLead.email}
          contextTitle={replyLead.vehicleTitle || LEAD_SOURCE_LABELS[replyLead.source]}
          customerNotes={replyLead.message}
          initialStatus={replyLead.status === 'new' ? 'in_progress' : replyLead.status}
          statusOptions={leadStatusOptions}
          initialReply={replyLead.staffReply}
          lastRepliedAt={replyLead.repliedAt}
          lastRepliedByName={replyLead.repliedByName}
          onSaveReply={handleSaveReply}
        />
      )}

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.mode === 'handled'
            ? `מחיקת ${deleteTarget.ids.length} לידים שטופלו`
            : 'מחיקת ליד'
        }
        description={
          deleteTarget?.mode === 'handled'
            ? `פעולה זו תמחק לצמיתות ${deleteTarget.ids.length} לידים בסטטוס "נסגר בהצלחה" או "לא רלוונטי". לא ניתן לבטל פעולה זו.`
            : deleteTarget
              ? `האם למחוק לצמיתות את הליד של ${deleteTarget.lead.fullName} (${deleteTarget.lead.phone})?`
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

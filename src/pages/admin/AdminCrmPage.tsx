import React, { useEffect, useState } from 'react';
import { CheckSquare, Square, Plus, Trash2 } from 'lucide-react';
import {
  fetchCrmActivities,
  fetchAllCustomers,
  fetchAllLeads,
  createCrmActivity,
  toggleCrmActivity,
  deleteCrmActivity,
  deleteCrmActivitiesBatch,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import type { CrmActivity, CrmActivityType, Customer, Lead } from '../../types/mdrive';

const ACTIVITY_LABELS: Record<CrmActivityType, string> = {
  call: 'שיחת טלפון',
  whatsapp: 'הודעת וואטסאפ',
  meeting: 'פגישה באולם',
  test_drive: 'נסיעת מבחן',
  note: 'הערה כללית',
};

export function AdminCrmPage() {
  const { isAdmin } = useAuth();
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  const [type, setType] = useState<CrmActivityType>('call');
  const [customerId, setCustomerId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [summary, setSummary] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; activity: CrmActivity }
    | { mode: 'completed'; ids: string[] }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [acts, custs, lds] = await Promise.all([
        fetchCrmActivities(100),
        fetchAllCustomers(100),
        fetchAllLeads(100),
      ]);
      setActivities(acts);
      setCustomers(custs);
      setLeads(lds);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    setSaving(true);
    try {
      await createCrmActivity({
        type,
        customerId: customerId || undefined,
        leadId: leadId || undefined,
        summary: summary.trim(),
        dueDate: dueDate || undefined,
        completed: false,
      });
      setSummary('');
      setDueDate('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (act: CrmActivity) => {
    const next = !act.completed;
    await toggleCrmActivity(act, next);
    setActivities((prev) => prev.map((a) => (a.id === act.id ? { ...a, completed: next } : a)));
  };

  const completedActivities = activities.filter((a) => a.completed);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteCrmActivity(deleteTarget.activity.id);
        setActivities((prev) => prev.filter((a) => a.id !== deleteTarget.activity.id));
      } else {
        await deleteCrmActivitiesBatch(deleteTarget.ids);
        const removed = new Set(deleteTarget.ids);
        setActivities((prev) => prev.filter((a) => !removed.has(a.id)));
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת פעילות ה-CRM.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleAdd(e)} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-base font-bold font-display text-slate-900">תיעוד פעילות ומשימת מעקב CRM</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CrmActivityType)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
          >
            {Object.entries(ACTIVITY_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>

          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
          >
            <option value="">קישור ללקוח (אופציונלי)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.phone})
              </option>
            ))}
          </select>

          <select
            value={leadId}
            onChange={(e) => setLeadId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
          >
            <option value="">קישור לליד (אופציונלי)</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.fullName} ({l.phone})
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            placeholder="סיכום שיחה, תזכורת או פעולה נדרשת..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            הוסף פעילות
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isAdmin && completedActivities.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              {completedActivities.length} משימות סומנו כבוצעו
            </span>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget({
                  mode: 'completed',
                  ids: completedActivities.map((a) => a.id),
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              נקה משימות שטופלו ({completedActivities.length})
            </button>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען פעילויות CRM...</div>
        ) : activities.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">אין פעילויות CRM מתועדות עדיין.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activities.map((act) => {
              const cust = customers.find((c) => c.id === act.customerId);
              const lead = leads.find((l) => l.id === act.leadId);
              return (
                <div key={act.id} className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void handleToggle(act)}
                      className="mt-0.5 text-emerald-600 cursor-pointer"
                    >
                      {act.completed ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-400" />}
                    </button>
                    <div>
                      <p className={`text-sm font-medium ${act.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {act.summary}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ACTIVITY_LABELS[act.type]}
                        {cust ? ` · לקוח: ${cust.fullName}` : ''}
                        {lead ? ` · ליד: ${lead.fullName}` : ''}
                        {act.dueDate ? ` · יעד: ${act.dueDate}` : ''}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget({ mode: 'single', activity: act });
                      }}
                      title="מחק פעילות"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.mode === 'completed'
            ? `מחיקת ${deleteTarget.ids.length} משימות שטופלו`
            : 'מחיקת פעילות CRM'
        }
        description={
          deleteTarget?.mode === 'completed'
            ? `פעולה זו תמחק לצמיתות ${deleteTarget.ids.length} פעילויות ומשימות CRM שכבר הושלמו.`
            : deleteTarget
              ? `האם למחוק לצמיתות את הפעילות "${deleteTarget.activity.summary}"?`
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

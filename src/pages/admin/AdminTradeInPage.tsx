import { useEffect, useState } from 'react';
import { MessageSquareReply, CheckCircle2, Search, Phone, Trash2 } from 'lucide-react';
import {
  fetchAllTradeInRequests,
  updateTradeInRequest,
  createCrmActivity,
  deleteTradeInRequest,
  deleteTradeInRequestsBatch,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { DirectReplyModal } from '../../components/admin/DirectReplyModal';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import {
  TradeInRequest,
  TradeInStatus,
  TRADE_IN_STATUS_LABELS,
  formatNumber,
  formatPhoneTelHref,
} from '../../types/mdrive';

export function AdminTradeInPage() {
  const { user, profile, isAdmin } = useAuth();
  const [requests, setRequests] = useState<TradeInRequest[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [replyItem, setReplyItem] = useState<TradeInRequest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; item: TradeInRequest }
    | { mode: 'handled'; ids: string[] }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    fetchAllTradeInRequests(100)
      .then(setRequests)
      .finally(() => setLoading(false));
  }, []);

  const handleUpdate = async (item: TradeInRequest, updates: Partial<TradeInRequest>) => {
    await updateTradeInRequest(item, updates);
    setRequests((prev) => prev.map((r) => (r.id === item.id ? { ...r, ...updates } : r)));
  };

  const handleSaveReply = async (payload: {
    replyText: string;
    status: string;
    estimatedOffer?: number;
  }) => {
    if (!replyItem) return;
    const repliedAt = new Date().toISOString();
    const repliedBy = user?.uid || '';
    const repliedByName = profile?.displayName || user?.email || 'צוות M DRIVE';
    const nextStatus = payload.status as TradeInStatus;

    const updates: Partial<TradeInRequest> = {
      status: nextStatus,
      estimatedOffer: payload.estimatedOffer,
      staffReply: payload.replyText,
      repliedAt,
      repliedBy,
      repliedByName,
    };

    await updateTradeInRequest(replyItem, updates);
    await createCrmActivity({
      customerId: replyItem.customerId,
      type: 'note',
      summary: `מענה להצעת טרייד-אין (${replyItem.fullName} — ${replyItem.currentMake} ${replyItem.currentModel}): ${payload.replyText.slice(0, 380)}`,
      completed: true,
    });

    setRequests((prev) =>
      prev.map((r) => (r.id === replyItem.id ? { ...r, ...updates } : r))
    );
    setReplyItem((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const filtered = requests.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${r.fullName} ${r.phone} ${r.currentLicensePlate || ''} ${r.currentMake} ${r.currentModel}`
      .toLowerCase()
      .includes(q);
  });

  const handledOffers = requests.filter(
    (r) => r.status === 'accepted' || r.status === 'declined'
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteTradeInRequest(deleteTarget.item.id);
        setRequests((prev) => prev.filter((r) => r.id !== deleteTarget.item.id));
      } else {
        await deleteTradeInRequestsBatch(deleteTarget.ids);
        const removed = new Set(deleteTarget.ids);
        setRequests((prev) => prev.filter((r) => !removed.has(r.id)));
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת ההצעה.');
    } finally {
      setDeleting(false);
    }
  };

  const statusOptions = Object.entries(TRADE_IN_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לפי שם, טלפון, דגם או לוחית רישוי..."
            className="w-full pr-9 pl-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
          />
        </div>

        {isAdmin && handledOffers.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeleteTarget({ mode: 'handled', ids: handledOffers.map((r) => r.id) });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            מחק הצעות שטופלו ({handledOffers.length})
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען בקשות טרייד-אין...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">טרם התקבלו בקשות טרייד-אין.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">פונה</th>
                  <th className="px-4 py-3">רכב קיים</th>
                  <th className="px-4 py-3">רכב יעד והערות</th>
                  <th className="px-4 py-3">הערכת שווי מגרש (₪)</th>
                  <th className="px-4 py-3">סטטוס</th>
                  <th className="px-4 py-3 text-left">מענה ישיר</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const telHref = formatPhoneTelHref(item.phone);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{item.fullName}</p>
                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span>{item.phone}</span>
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
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-800">
                          {item.currentMake} {item.currentModel} ({item.currentYear})
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {formatNumber(item.currentMileage)} ק״מ · יד {item.currentHand}
                          {item.currentFuelType ? ` · ${item.currentFuelType}` : ''}
                          {item.currentTransmission ? ` · ${item.currentTransmission}` : ''}
                        </p>
                        {item.currentLicensePlate && (
                          <p className="text-emerald-700 font-mono tabular-nums mt-0.5">
                            לוחית: {item.currentLicensePlate}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 max-w-xs space-y-1">
                        <p>{item.targetVehicleTitle || 'כללי'}</p>
                        {item.staffReply && (
                          <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded px-2 py-0.5">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">תשובה: {item.staffReply}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          key={`${item.id}-${item.estimatedOffer ?? 'empty'}`}
                          type="number"
                          min={0}
                          defaultValue={item.estimatedOffer ?? ''}
                          placeholder="הזן הערכה..."
                          onBlur={(e) => {
                            const val = e.target.value ? Number(e.target.value) : undefined;
                            if (val !== undefined && val !== item.estimatedOffer) {
                              void handleUpdate(item, { estimatedOffer: val });
                            }
                          }}
                          className="w-32 px-2.5 py-1.5 rounded border border-slate-200 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={item.status}
                          onChange={(e) => void handleUpdate(item, { status: e.target.value as TradeInStatus })}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                        >
                          {Object.entries(TRADE_IN_STATUS_LABELS).map(([k, lbl]) => (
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
                            onClick={() => setReplyItem(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquareReply className="w-3.5 h-3.5" />
                            {item.staffReply ? 'עדכן הצעה ותגובה' : 'השב והצע מחיר'}
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({ mode: 'single', item });
                              }}
                              title="מחק הצעה"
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

      {replyItem && (
        <DirectReplyModal
          isOpen={Boolean(replyItem)}
          onClose={() => setReplyItem(null)}
          itemType="trade_in"
          customerName={replyItem.fullName}
          customerPhone={replyItem.phone}
          customerEmail={replyItem.email}
          contextTitle={`${replyItem.currentMake} ${replyItem.currentModel} (${replyItem.currentYear})${
            replyItem.currentLicensePlate ? ` · לוחית ${replyItem.currentLicensePlate}` : ''
          }`}
          customerNotes={replyItem.conditionNotes}
          initialStatus={replyItem.status === 'new' ? 'offer_sent' : replyItem.status}
          statusOptions={statusOptions}
          initialEstimatedOffer={replyItem.estimatedOffer}
          initialReply={replyItem.staffReply}
          lastRepliedAt={replyItem.repliedAt}
          lastRepliedByName={replyItem.repliedByName}
          onSaveReply={handleSaveReply}
        />
      )}

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.mode === 'handled'
            ? `מחיקת ${deleteTarget.ids.length} הצעות שטופלו`
            : 'מחיקת הצעת טרייד-אין'
        }
        description={
          deleteTarget?.mode === 'handled'
            ? `פעולה זו תמחק לצמיתות ${deleteTarget.ids.length} הצעות טרייד-אין בסטטוס "אושרה עסקה" או "נדחה".`
            : deleteTarget
              ? `האם למחוק לצמיתות את ההצעה של ${deleteTarget.item.fullName} (${deleteTarget.item.currentMake} ${deleteTarget.item.currentModel})?`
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

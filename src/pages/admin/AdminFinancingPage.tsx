import { useEffect, useState } from 'react';
import { MessageSquareReply, CheckCircle2, Phone } from 'lucide-react';
import {
  fetchAllFinancingRequests,
  updateFinancingRequest,
  createCrmActivity,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { DirectReplyModal } from '../../components/admin/DirectReplyModal';
import {
  FinancingRequest,
  FinancingStatus,
  FINANCING_STATUS_LABELS,
  formatCurrencyILS,
  formatPhoneTelHref,
} from '../../types/mdrive';

export function AdminFinancingPage() {
  const { user, profile } = useAuth();
  const [requests, setRequests] = useState<FinancingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyItem, setReplyItem] = useState<FinancingRequest | null>(null);

  useEffect(() => {
    fetchAllFinancingRequests(100)
      .then(setRequests)
      .finally(() => setLoading(false));
  }, []);

  const handleStatusChange = async (item: FinancingRequest, status: FinancingStatus) => {
    await updateFinancingRequest(item, { status });
    setRequests((prev) => prev.map((r) => (r.id === item.id ? { ...r, status } : r)));
  };

  const handleSaveReply = async (payload: { replyText: string; status: string }) => {
    if (!replyItem) return;
    const repliedAt = new Date().toISOString();
    const repliedBy = user?.uid || '';
    const repliedByName = profile?.displayName || user?.email || 'צוות M DRIVE';
    const nextStatus = payload.status as FinancingStatus;

    const updates: Partial<FinancingRequest> = {
      status: nextStatus,
      staffReply: payload.replyText,
      repliedAt,
      repliedBy,
      repliedByName,
    };

    await updateFinancingRequest(replyItem, updates);
    await createCrmActivity({
      customerId: replyItem.customerId,
      type: 'note',
      summary: `מענה לבקשת מימון (${replyItem.fullName} — ${formatCurrencyILS(replyItem.requestedAmount)}): ${payload.replyText.slice(0, 380)}`,
      completed: true,
    });

    setRequests((prev) =>
      prev.map((r) => (r.id === replyItem.id ? { ...r, ...updates } : r))
    );
    setReplyItem((prev) => (prev ? { ...prev, ...updates } : null));
  };

  const statusOptions = Object.entries(FINANCING_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">טוען בקשות מימון...</div>
      ) : requests.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">טרם הוגשו בקשות מימון.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
              <tr>
                <th className="px-4 py-3">מבקש</th>
                <th className="px-4 py-3">רכב ומענה</th>
                <th className="px-4 py-3">סכום מבוקש / מקדמה</th>
                <th className="px-4 py-3">תעסוקה והכנסה</th>
                <th className="px-4 py-3">סטטוס</th>
                <th className="px-4 py-3 text-left">פעולה</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((item) => {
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
                      {item.nationalId && (
                        <p className="text-xs text-emerald-700 font-mono tabular-nums mt-0.5">
                          ת״ז לבדיקה: {item.nationalId}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-xs space-y-1">
                      <p>{item.vehicleTitle || 'בקשת מימון כללית'}</p>
                      {item.staffReply && (
                        <div className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded px-2 py-0.5">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">תשובה: {item.staffReply}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      <p className="font-bold text-slate-900">{formatCurrencyILS(item.requestedAmount)}</p>
                      <p className="text-slate-500">
                        מקדמה {formatCurrencyILS(item.downPayment)} · {item.months} חודשים
                        {item.annualRatePercent !== undefined ? ` · ${item.annualRatePercent}%` : ''}
                      </p>
                      {item.estimatedMonthlyPayment !== undefined && (
                        <p className="text-emerald-700 font-semibold mt-0.5">
                          החזר משוער: {formatCurrencyILS(item.estimatedMonthlyPayment)}/חודש
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {item.employmentStatus || '—'}
                      {item.monthlyIncome ? ` · ${formatCurrencyILS(item.monthlyIncome)}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={item.status}
                        onChange={(e) => void handleStatusChange(item, e.target.value as FinancingStatus)}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                      >
                        {Object.entries(FINANCING_STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-left">
                      <button
                        type="button"
                        onClick={() => setReplyItem(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        {item.staffReply ? 'עדכן תגובה' : 'השב ללקוח'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {replyItem && (
        <DirectReplyModal
          isOpen={Boolean(replyItem)}
          onClose={() => setReplyItem(null)}
          itemType="financing"
          customerName={replyItem.fullName}
          customerPhone={replyItem.phone}
          customerEmail={replyItem.email}
          contextTitle={`${replyItem.vehicleTitle || 'בקשת מימון'} · ${formatCurrencyILS(replyItem.requestedAmount)} (${replyItem.months} חודשים)`}
          customerNotes={replyItem.notes}
          initialStatus={replyItem.status === 'new' ? 'reviewing' : replyItem.status}
          statusOptions={statusOptions}
          initialReply={replyItem.staffReply}
          lastRepliedAt={replyItem.repliedAt}
          lastRepliedByName={replyItem.repliedByName}
          onSaveReply={handleSaveReply}
        />
      )}
    </div>
  );
}

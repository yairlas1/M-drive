import React, { useEffect, useState } from 'react';
import { Plus, Handshake, Lock, Trash2 } from 'lucide-react';
import {
  fetchAllDeals,
  fetchDealPrivateProfits,
  fetchPublicVehicles,
  fetchAllCustomers,
  fetchVehiclePrivateFinancial,
  createDeal,
  updateDealStatus,
  deleteDeal,
  deleteDealsBatch,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import {
  Deal,
  DealPrivateProfit,
  DealStatus,
  PaymentMethod,
  Vehicle,
  Customer,
  DEAL_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

export function AdminDealsPage() {
  const { canViewProfit, isAdmin } = useAuth();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [profitsMap, setProfitsMap] = useState<Record<string, DealPrivateProfit>>({});
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; deal: Deal }
    | { mode: 'cancelled'; ids: string[] }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [vehicleId, setVehicleId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [salePrice, setSalePrice] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [depositAmount, setDepositAmount] = useState(0);
  const [financingAmount, setFinancingAmount] = useState(0);
  const [tradeInAllowance, setTradeInAllowance] = useState(0);
  const [commissionAmount, setCommissionAmount] = useState(0);
  const [status, setStatus] = useState<DealStatus>('proposal');
  const [dealDate, setDealDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [dList, vList, cList] = await Promise.all([
        fetchAllDeals(100),
        fetchPublicVehicles(100),
        fetchAllCustomers(100),
      ]);
      setDeals(dList);
      setVehicles(vList);
      setCustomers(cList);
      if (canViewProfit) {
        const pList = await fetchDealPrivateProfits(100);
        const map: Record<string, DealPrivateProfit> = {};
        for (const p of pList) map[p.dealId] = p;
        setProfitsMap(map);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [canViewProfit]);

  const handleVehicleSelect = (vId: string) => {
    setVehicleId(vId);
    const v = vehicles.find((item) => item.id === vId);
    if (v) setSalePrice(v.price);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === vehicleId);
    const cust = customers.find((c) => c.id === customerId);
    if (!veh || !cust) return;

    setSaving(true);
    try {
      let profitInput: { purchasePrice: number; totalExpenses: number; commissionAmount?: number } | undefined;
      if (canViewProfit) {
        const fin = await fetchVehiclePrivateFinancial(veh.id);
        profitInput = {
          purchasePrice: fin?.purchasePrice || 0,
          totalExpenses: fin?.totalExpenses || 0,
          commissionAmount: Number(commissionAmount || 0),
        };
      }

      await createDeal(
        {
          vehicleId: veh.id,
          vehicleTitle: `${veh.make} ${veh.model} (${veh.year})`,
          customerId: cust.id,
          customerName: cust.fullName,
          salePrice: Number(salePrice),
          paymentMethod,
          depositAmount: depositAmount > 0 ? Number(depositAmount) : undefined,
          financingAmount: financingAmount > 0 ? Number(financingAmount) : undefined,
          tradeInAllowance: tradeInAllowance > 0 ? Number(tradeInAllowance) : undefined,
          status,
          notes: notes.trim() || undefined,
          dealDate,
        },
        profitInput
      );
      setShowCreate(false);
      setNotes('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (deal: Deal, nextStatus: DealStatus) => {
    await updateDealStatus(deal, nextStatus);
    setDeals((prev) => prev.map((d) => (d.id === deal.id ? { ...d, status: nextStatus } : d)));
  };

  const cancelledDeals = deals.filter((d) => d.status === 'cancelled');

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteDeal(deleteTarget.deal.id);
        setDeals((prev) => prev.filter((d) => d.id !== deleteTarget.deal.id));
      } else {
        await deleteDealsBatch(deleteTarget.ids);
        const removed = new Set(deleteTarget.ids);
        setDeals((prev) => prev.filter((d) => !removed.has(d.id)));
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת העסקה.');
    } finally {
      setDeleting(false);
    }
  };

  const availableVehicles = vehicles.filter((v) => v.status !== 'sold');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          סגירת עסקה מעדכנת אוטומטית את סטטוס הרכב במלאי ושומרת חישוב רווחיות למורשים בלבד.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && cancelledDeals.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget({ mode: 'cancelled', ids: cancelledDeals.map((d) => d.id) });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              מחק עסקאות שבוטלו ({cancelledDeals.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            פתיחת עסקה חדשה
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={(e) => void handleCreate(e)} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold font-display">
            <Handshake className="w-4 h-4 text-emerald-600" />
            <span>פרטי עסקה חדשה</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">רכב *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => handleVehicleSelect(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">בחר רכב מהמלאי...</option>
                {availableVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.year}) — {formatCurrencyILS(v.price)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">לקוח *</label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">בחר לקוח...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">מחיר סגירה סופי (₪) *</label>
              <input
                type="number"
                required
                min={0}
                value={salePrice}
                onChange={(e) => setSalePrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">אמצעי תשלום</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">סטטוס עסקה</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DealStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(DEAL_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">תאריך עסקה</label>
              <input
                type="date"
                required
                value={dealDate}
                onChange={(e) => setDealDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">מקדמה (₪)</label>
              <input
                type="number"
                min={0}
                value={depositAmount}
                onChange={(e) => setDepositAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">סכום מימון (₪)</label>
              <input
                type="number"
                min={0}
                value={financingAmount}
                onChange={(e) => setFinancingAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">זיכוי טרייד-אין (₪)</label>
              <input
                type="number"
                min={0}
                value={tradeInAllowance}
                onChange={(e) => setTradeInAllowance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            {canViewProfit && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">עמלת מכירה פנימית (₪)</label>
                <input
                  type="number"
                  min={0}
                  value={commissionAmount}
                  onChange={(e) => setCommissionAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
                />
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder="הערות לעסקה..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'שומר עסקה...' : 'שמור עסקה'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען עסקאות...</div>
        ) : deals.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">לא נרשמו עסקאות עדיין.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">תאריך</th>
                  <th className="px-4 py-3">רכב</th>
                  <th className="px-4 py-3">לקוח</th>
                  <th className="px-4 py-3">מחיר מכירה</th>
                  <th className="px-4 py-3">אמצעי תשלום</th>
                  {canViewProfit && (
                    <th className="px-4 py-3">
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3 text-emerald-600" />
                        רווח נקי
                      </span>
                    </th>
                  )}
                  <th className="px-4 py-3">סטטוס</th>
                  {isAdmin && <th className="px-4 py-3 text-left">מחיקה</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deals.map((deal) => {
                  const profit = profitsMap[deal.id];
                  return (
                    <tr key={deal.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">{deal.dealDate}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{deal.vehicleTitle}</td>
                      <td className="px-4 py-3 text-slate-700">{deal.customerName}</td>
                      <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                        {formatCurrencyILS(deal.salePrice)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {PAYMENT_METHOD_LABELS[deal.paymentMethod]}
                      </td>
                      {canViewProfit && (
                        <td className="px-4 py-3 font-bold tabular-nums text-emerald-700">
                          {profit ? formatCurrencyILS(profit.netProfit) : '—'}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <select
                          value={deal.status}
                          onChange={(e) => void handleStatusChange(deal, e.target.value as DealStatus)}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                        >
                          {Object.entries(DEAL_STATUS_LABELS).map(([k, lbl]) => (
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
                              setDeleteTarget({ mode: 'single', deal });
                            }}
                            title="מחק עסקה / הצעה"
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

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.mode === 'cancelled'
            ? `מחיקת ${deleteTarget.ids.length} עסקאות שבוטלו`
            : 'מחיקת עסקה / הצעת מחיר'
        }
        description={
          deleteTarget?.mode === 'cancelled'
            ? `פעולה זו תמחק לצמיתות ${deleteTarget.ids.length} עסקאות שבוטלו כולל נתוני הרווחיות המקושרים אליהן.`
            : deleteTarget
              ? `האם למחוק לצמיתות את העסקה עבור ${deleteTarget.deal.vehicleTitle} (${deleteTarget.deal.customerName})?`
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

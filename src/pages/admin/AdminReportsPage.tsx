import { useEffect, useState } from 'react';
import { Download, Lock } from 'lucide-react';
import {
  fetchPublicVehicles,
  fetchAllPrivateFinancials,
  fetchAllDeals,
  fetchDealPrivateProfits,
  fetchAllLeads,
  fetchExpenses,
  fetchAllPublications,
} from '../../services/firestoreService';
import { downloadReportCsv } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import {
  Vehicle,
  VehiclePrivateFinancial,
  Deal,
  DealPrivateProfit,
  Lead,
  Expense,
  Publication,
  VEHICLE_STATUS_LABELS,
  DEAL_STATUS_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

export function AdminReportsPage() {
  const { canViewProfit } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [financials, setFinancials] = useState<VehiclePrivateFinancial[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [profits, setProfits] = useState<DealPrivateProfit[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const tasks: Promise<unknown>[] = [
      fetchPublicVehicles(200).then((v) => active && setVehicles(v)),
      fetchAllDeals(200).then((d) => active && setDeals(d)),
      fetchAllLeads(200).then((l) => active && setLeads(l)),
      fetchAllPublications(100).then((p) => active && setPublications(p)),
    ];
    if (canViewProfit) {
      tasks.push(
        fetchAllPrivateFinancials(200).then((f) => active && setFinancials(f)),
        fetchDealPrivateProfits(200).then((p) => active && setProfits(p)),
        fetchExpenses().then((e) => active && setExpenses(e))
      );
    }
    Promise.all(tasks).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [canViewProfit]);

  const totalInventoryAsking = vehicles
    .filter((v) => v.status !== 'sold')
    .reduce((sum, v) => sum + v.price, 0);
  const totalPurchaseCost = financials.reduce((sum, f) => sum + f.purchasePrice, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const completedDeals = deals.filter((d) => d.status === 'completed');
  const totalRevenue = completedDeals.reduce((sum, d) => sum + d.salePrice, 0);
  const totalNetProfit = profits.reduce((sum, p) => sum + p.netProfit, 0);
  const wonLeads = leads.filter((l) => l.status === 'closed_won').length;
  const conversionRate = leads.length ? Math.round((wonLeads / leads.length) * 100) : 0;
  const totalAdSpend = publications.reduce((sum, p) => sum + p.budget, 0);

  const exportInventoryCsv = async () => {
    const headers = ['יצרן', 'דגם', 'שנתון', 'ק״מ', 'מחיר תצוגה', 'סטטוס'];
    const rows = vehicles.map((v) => [
      v.make,
      `${v.model} ${v.trim || ''}`.trim(),
      v.year,
      v.mileage,
      v.price,
      VEHICLE_STATUS_LABELS[v.status],
    ]);
    await downloadReportCsv('mdrive_inventory_report', headers, rows);
  };

  const exportDealsCsv = async () => {
    const headers = canViewProfit
      ? ['תאריך', 'רכב', 'לקוח', 'מחיר מכירה', 'סטטוס', 'רווח גולמי', 'רווח נקי']
      : ['תאריך', 'רכב', 'לקוח', 'מחיר מכירה', 'סטטוס'];
    const rows = deals.map((d) => {
      const p = profits.find((item) => item.dealId === d.id);
      return canViewProfit
        ? [d.dealDate, d.vehicleTitle, d.customerName, d.salePrice, DEAL_STATUS_LABELS[d.status], p?.grossProfit ?? 0, p?.netProfit ?? 0]
        : [d.dealDate, d.vehicleTitle, d.customerName, d.salePrice, DEAL_STATUS_LABELS[d.status]];
    });
    await downloadReportCsv('mdrive_deals_report', headers, rows);
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">מחשב דוחות...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">דוחות ביצועים, מלאי, המרות לידים ושיווק בזמן אמת.</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void exportInventoryCsv()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ייצוא מלאי CSV
          </button>
          <button
            type="button"
            onClick={() => void exportDealsCsv()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ייצוא עסקאות CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-1">
          <p className="text-xs text-slate-500">שווי מלאי פעיל (מחירי תצוגה)</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatCurrencyILS(totalInventoryAsking)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-1">
          <p className="text-xs text-slate-500">מחזור מכירות שהושלם</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatCurrencyILS(totalRevenue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-1">
          <p className="text-xs text-slate-500">שיעור המרת לידים</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{conversionRate}%</p>
          <p className="text-xs text-slate-500 tabular-nums">{wonLeads} מתוך {leads.length} לידים</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-1">
          <p className="text-xs text-slate-500">תקציב פרסום כולל</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatCurrencyILS(totalAdSpend)}</p>
        </div>
      </div>

      {canViewProfit && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold font-display">
            <Lock className="w-4 h-4 text-emerald-600" />
            <span>דוח רווחיות ועלויות (למורשים בלבד)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-xs text-slate-500">סך עלות רכישת רכבים רשומה</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums">{formatCurrencyILS(totalPurchaseCost)}</p>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 space-y-1">
              <p className="text-xs text-slate-500">סך הוצאות השבחה ותפעול</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums">{formatCurrencyILS(totalExpenses)}</p>
            </div>
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-100 space-y-1">
              <p className="text-xs text-emerald-700 font-semibold">רווח נקי מצטבר מעסקאות</p>
              <p className="text-xl font-extrabold text-emerald-800 tabular-nums">{formatCurrencyILS(totalNetProfit)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

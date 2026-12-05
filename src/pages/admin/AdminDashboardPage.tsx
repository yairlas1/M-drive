import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Inbox, Landmark, ArrowLeftRight, Handshake, TrendingUp, PlusCircle } from 'lucide-react';
import {
  fetchPublicVehicles,
  fetchAllLeads,
  fetchAllFinancingRequests,
  fetchAllTradeInRequests,
  fetchAllDeals,
  fetchDealPrivateProfits,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import {
  Vehicle,
  Lead,
  FinancingRequest,
  TradeInRequest,
  Deal,
  DealPrivateProfit,
  LEAD_STATUS_LABELS,
  VEHICLE_STATUS_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

export function AdminDashboardPage() {
  const { canViewProfit } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [financing, setFinancing] = useState<FinancingRequest[]>([]);
  const [tradeIns, setTradeIns] = useState<TradeInRequest[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [profits, setProfits] = useState<DealPrivateProfit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const tasks: Promise<unknown>[] = [
      fetchPublicVehicles(100).then((v) => active && setVehicles(v)),
      fetchAllLeads(100).then((l) => active && setLeads(l)),
      fetchAllFinancingRequests(100).then((f) => active && setFinancing(f)),
      fetchAllTradeInRequests(100).then((t) => active && setTradeIns(t)),
      fetchAllDeals(100).then((d) => active && setDeals(d)),
    ];
    if (canViewProfit) {
      tasks.push(fetchDealPrivateProfits(100).then((p) => active && setProfits(p)));
    }
    Promise.all(tasks).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [canViewProfit]);

  const availableCount = vehicles.filter((v) => v.status === 'available').length;
  const openLeadsCount = leads.filter((l) => l.status === 'new' || l.status === 'in_progress').length;
  const pendingFinCount = financing.filter((f) => f.status === 'new' || f.status === 'reviewing').length;
  const pendingTradeCount = tradeIns.filter((t) => t.status === 'new' || t.status === 'inspecting').length;
  const completedDeals = deals.filter((d) => d.status === 'completed');
  const totalSalesRevenue = completedDeals.reduce((acc, d) => acc + d.salePrice, 0);
  const totalNetProfit = profits.reduce((acc, p) => acc + p.netProfit, 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/admin/inventory" className="p-5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>רכבים זמינים במלאי</span>
            <Car className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">{availableCount}</p>
          <p className="text-xs text-slate-500 tabular-nums">סה״כ {vehicles.length} רכבים רשומים</p>
        </Link>

        <Link to="/admin/leads" className="p-5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>לידים פתוחים לטיפול</span>
            <Inbox className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">{openLeadsCount}</p>
          <p className="text-xs text-slate-500 tabular-nums">סה״כ {leads.length} פניות במערכת</p>
        </Link>

        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>בקשות מימון וטרייד-אין</span>
            <div className="flex items-center gap-1 text-emerald-600">
              <Landmark className="w-4 h-4" />
              <ArrowLeftRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {pendingFinCount + pendingTradeCount}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {pendingFinCount} מימון · {pendingTradeCount} טרייד-אין ממתינים
          </p>
        </div>

        <Link to="/admin/deals" className="p-5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>{canViewProfit ? 'רווח נקי מעסקאות' : 'עסקאות שהושלמו'}</span>
            {canViewProfit ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <Handshake className="w-4 h-4 text-emerald-600" />
            )}
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {canViewProfit ? formatCurrencyILS(totalNetProfit) : completedDeals.length}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            מחזור מכירות: {formatCurrencyILS(totalSalesRevenue)}
          </p>
        </Link>
      </div>

      {/* Main Split Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold font-display text-slate-900">לידים אחרונים</h2>
            <Link to="/admin/leads" className="text-xs font-semibold text-emerald-600 hover:text-emerald-700">
              לכל הלידים
            </Link>
          </div>
          {leads.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              טרם התקבלו לידים במערכת. פניות מהאתר יופיעו כאן בזמן אמת.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {leads.slice(0, 6).map((lead) => (
                <div key={lead.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{lead.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {lead.phone} {lead.vehicleTitle ? `· ${lead.vehicleTitle}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                    {LEAD_STATUS_LABELS[lead.status]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold font-display text-slate-900">מלאי אחרון</h2>
            <Link to="/admin/vehicles/new" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700">
              <PlusCircle className="w-3.5 h-3.5" />
              הוסף רכב
            </Link>
          </div>
          {vehicles.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">אין רכבים במלאי עדיין.</p>
              <Link
                to="/admin/vehicles/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
              >
                הוסף רכב ראשון
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {vehicles.slice(0, 6).map((veh) => (
                <Link
                  key={veh.id}
                  to={`/admin/vehicles/${veh.id}/edit`}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {veh.make} {veh.model} ({veh.year})
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatCurrencyILS(veh.price)} · {VEHICLE_STATUS_LABELS[veh.status]}
                    </p>
                  </div>
                  <span className="text-xs text-emerald-600 font-semibold whitespace-nowrap">עריכה</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

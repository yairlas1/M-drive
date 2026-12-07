import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, PlusCircle, Pencil, Trash2, Star, Sparkles } from 'lucide-react';
import {
  fetchPublicVehicles,
  fetchAllPrivateFinancials,
  updateVehiclePublic,
  deleteVehicle,
} from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { VehicleSocialAdModal } from '../../components/admin/VehicleSocialAdModal';
import {
  Vehicle,
  VehiclePrivateFinancial,
  VehicleStatus,
  VEHICLE_STATUS_LABELS,
  formatCurrencyILS,
  formatNumber,
} from '../../types/mdrive';

export function AdminInventoryPage() {
  const { isAdmin, canViewProfit } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [financialsMap, setFinancialsMap] = useState<Record<string, VehiclePrivateFinancial>>({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [selectedAdVehicle, setSelectedAdVehicle] = useState<Vehicle | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await fetchPublicVehicles(100);
      setVehicles(list);
      if (canViewProfit) {
        const finList = await fetchAllPrivateFinancials(100);
        const map: Record<string, VehiclePrivateFinancial> = {};
        for (const f of finList) map[f.vehicleId] = f;
        setFinancialsMap(map);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [canViewProfit]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (q) {
        const plate = financialsMap[v.id]?.licensePlate || '';
        const hay = `${v.make} ${v.model} ${v.trim || ''} ${v.year} ${plate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vehicles, financialsMap, search, statusFilter]);

  const handleStatusChange = async (veh: Vehicle, status: VehicleStatus) => {
    await updateVehiclePublic(veh.id, { status });
    setVehicles((prev) => prev.map((item) => (item.id === veh.id ? { ...item, status } : item)));
  };

  const handleFeaturedToggle = async (veh: Vehicle) => {
    const featured = !veh.featured;
    await updateVehiclePublic(veh.id, { featured });
    setVehicles((prev) => prev.map((item) => (item.id === veh.id ? { ...item, featured } : item)));
  };

  const handleDelete = async (veh: Vehicle) => {
    await deleteVehicle(veh.id);
    setVehicles((prev) => prev.filter((item) => item.id !== veh.id));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש יצרן, דגם, שנתון או לוחית..."
              className="w-full pr-9 pl-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-slate-200">
            {(['all', 'available', 'reserved', 'sold'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  statusFilter === st ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'הכל' : VEHICLE_STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/vehicles/new?focus=plate"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5 text-emerald-600" />
            הוספה לפי מספר רכב
          </Link>
          <Link
            to="/admin/vehicles/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            הוספת רכב חדש
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען מלאי...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500">לא נמצאו רכבים במלאי.</p>
            <Link
              to="/admin/vehicles/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              הוסף רכב למלאי
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">רכב</th>
                  <th className="px-4 py-3">שנתון / ק״מ / יד</th>
                  <th className="px-4 py-3">מחיר תצוגה</th>
                  {canViewProfit && <th className="px-4 py-3">עלות קנייה + הוצאות</th>}
                  <th className="px-4 py-3">סטטוס</th>
                  <th className="px-4 py-3">מומלץ</th>
                  <th className="px-4 py-3 text-left">פעולות</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((veh) => {
                  const fin = financialsMap[veh.id];
                  const totalCost = fin ? fin.purchasePrice + fin.totalExpenses : null;
                  return (
                    <tr key={veh.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link to={`/admin/vehicles/${veh.id}/edit`} className="flex items-center gap-3 group">
                          <div className="w-14 h-10 rounded bg-slate-100 overflow-hidden shrink-0 border border-slate-200 flex items-center justify-center text-[10px] text-slate-400">
                            {veh.mainImageUrl ? (
                              <img
                                src={veh.mainImageUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>אין תמונה</span>
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                              {veh.make} {veh.model} {veh.trim || ''}
                            </p>
                            {canViewProfit && fin?.licensePlate && (
                              <p className="text-xs text-slate-500 font-mono tabular-nums">{fin.licensePlate}</p>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                        {veh.year} · {formatNumber(veh.mileage)} ק״מ · יד {veh.hand}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                        {formatCurrencyILS(veh.price)}
                      </td>
                      {canViewProfit && (
                        <td className="px-4 py-3 text-xs text-slate-700 tabular-nums">
                          {totalCost !== null ? formatCurrencyILS(totalCost) : '—'}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <select
                          value={veh.status}
                          onChange={(e) => void handleStatusChange(veh, e.target.value as VehicleStatus)}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium text-slate-800"
                        >
                          <option value="available">זמין למכירה</option>
                          <option value="reserved">שמור</option>
                          <option value="sold">נמכר</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void handleFeaturedToggle(veh)}
                          title="הדגש בעמוד הבית"
                          className={`p-1.5 rounded cursor-pointer ${
                            veh.featured ? 'text-amber-500' : 'text-slate-300 hover:text-slate-500'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedAdVehicle(veh)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 cursor-pointer whitespace-nowrap"
                            title="צור מודעת AI למרקטפלייס ואינסטגרם"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            מודעת AI / מרקט
                          </button>
                          <Link
                            to={`/admin/vehicles/${veh.id}/edit`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            עריכה
                          </Link>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(veh)}
                              className="p-1.5 rounded border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 cursor-pointer"
                              title="מחק רכב"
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

      <VehicleSocialAdModal
        vehicle={selectedAdVehicle}
        isOpen={Boolean(selectedAdVehicle)}
        onClose={() => setSelectedAdVehicle(null)}
      />
    </div>
  );
}

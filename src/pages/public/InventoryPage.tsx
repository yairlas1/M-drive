import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, CarFront, RotateCcw } from 'lucide-react';
import { fetchPublicVehicles } from '../../services/firestoreService';
import { VehicleCard } from '../../components/VehicleCard';
import type { Vehicle, FuelType, TransmissionType } from '../../types/mdrive';

export function InventoryPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [fuelFilter, setFuelFilter] = useState<FuelType | 'all'>('all');
  const [transmissionFilter, setTransmissionFilter] = useState<TransmissionType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'all'>('active');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minYear, setMinYear] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'mileage_asc'>('newest');

  useEffect(() => {
    let active = true;
    fetchPublicVehicles(100)
      .then((list) => {
        if (active) setVehicles(list);
      })
      .catch(() => {
        // Prevent uncaught rejection when network is temporarily unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxP = maxPrice ? Number(maxPrice) : null;
    const minY = minYear ? Number(minYear) : null;

    const list = vehicles.filter((v) => {
      if (statusFilter === 'active' && v.status === 'sold') return false;
      if (fuelFilter !== 'all' && v.fuelType !== fuelFilter) return false;
      if (transmissionFilter !== 'all' && v.transmission !== transmissionFilter) return false;
      if (maxP && v.price > maxP) return false;
      if (minY && v.year < minY) return false;
      if (q) {
        const hay = `${v.make} ${v.model} ${v.trim || ''} ${v.year} ${v.color || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'mileage_asc') return a.mileage - b.mileage;
      return b.year - a.year;
    });
  }, [vehicles, searchQuery, fuelFilter, transmissionFilter, statusFilter, maxPrice, minYear, sortBy]);

  const resetFilters = () => {
    setSearchQuery('');
    setFuelFilter('all');
    setTransmissionFilter('all');
    setStatusFilter('active');
    setMaxPrice('');
    setMinYear('');
    setSortBy('newest');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold font-display text-white">מלאי רכבים</h1>
          <p className="text-sm text-zinc-400">
            כל הרכבים באולם התצוגה עם מפרט טכני מלא ומחיר שקוף
          </p>
        </div>
        <div className="text-sm text-zinc-400 tabular-nums">
          מציג <span className="text-white font-semibold">{filtered.length}</span> רכבים
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <span>סינון ומיון מלאי</span>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            איפוס סינון
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-zinc-500 absolute right-3 top-3" />
            <input
              type="search"
              name="mdrive-catalog-filter"
              autoComplete="off"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חיפוש לפי יצרן, דגם או שנה..."
              className="w-full pr-9 pl-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={fuelFilter}
            onChange={(e) => setFuelFilter(e.target.value as FuelType | 'all')}
            className="px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="all">כל סוגי הדלק</option>
            <option value="בנזין">בנזין</option>
            <option value="היברידי">היברידי</option>
            <option value="פלאג-אין">פלאג-אין</option>
            <option value="חשמלי">חשמלי</option>
            <option value="דיזל">דיזל</option>
          </select>

          <select
            value={transmissionFilter}
            onChange={(e) => setTransmissionFilter(e.target.value as TransmissionType | 'all')}
            className="px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="all">כל תיבות ההילוכים</option>
            <option value="אוטומטית">אוטומטית</option>
            <option value="רובוטית">רובוטית</option>
            <option value="חשמלית">חשמלית</option>
            <option value="ידנית">ידנית</option>
          </select>

          <input
            type="number"
            name="mdrive-min-year"
            autoComplete="off"
            value={minYear}
            onChange={(e) => setMinYear(e.target.value)}
            placeholder="משנתון (למשל 2020)"
            className="px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500 tabular-nums"
          />

          <input
            type="number"
            name="mdrive-max-price"
            autoComplete="off"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="תקציב מקסימלי (₪)"
            className="px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500 tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-950 border border-zinc-800">
            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === 'active' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              זמינים ושמורים
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === 'all' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              הכל כולל נמכרו
            </button>
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="newest">מיון: שנתון חדש לישן</option>
            <option value="price_asc">מיון: מחיר מהנמוך לגבוה</option>
            <option value="price_desc">מיון: מחיר מהגבוה לנמוך</option>
            <option value="mileage_asc">מיון: קילומטראז׳ נמוך</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 rounded-xl bg-zinc-900/60 border border-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((vehicle) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-12 text-center space-y-3">
          <CarFront className="w-10 h-10 text-zinc-600 mx-auto" />
          <h3 className="text-lg font-bold font-display text-white">לא נמצאו רכבים התואמים לחיפוש</h3>
          <p className="text-sm text-zinc-400">נסו לשנות את תנאי הסינון או להשאיר פנייה ונאתר עבורכם רכב מתאים.</p>
        </div>
      )}
    </div>
  );
}

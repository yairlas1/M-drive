import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { InquiryForm } from '../../components/InquiryForm';
import { fetchPublicVehicles } from '../../services/firestoreService';
import type { Vehicle } from '../../types/mdrive';

export function InquiryPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  useEffect(() => {
    fetchPublicVehicles(60).then((list) => setVehicles(list.filter((v) => v.status !== 'sold')));
  }, []);

  const selectedVeh = vehicles.find((v) => v.id === selectedVehicleId);
  const vehicleTitle = selectedVeh ? `${selectedVeh.make} ${selectedVeh.model} (${selectedVeh.year})` : undefined;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold text-emerald-400">טופס התעניינות</p>
        <h1 className="text-3xl font-extrabold font-display text-white">תיאום שיחה או נסיעת מבחן</h1>
        <p className="text-sm text-zinc-400">
          בחרו רכב שמעניין אתכם או השאירו בקשה כללית לרכב שאתם מחפשים.
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-300 block">בחירת רכב (אופציונלי)</label>
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="">התעניינות כללית / הזמנת רכב לפי דרישה</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.make} {v.model} ({v.year})
              </option>
            ))}
          </select>
        </div>

        <InquiryForm
          vehicleId={selectedVehicleId || undefined}
          vehicleTitle={vehicleTitle}
          source="vehicle_inquiry"
        />

        <div className="pt-2 text-center">
          <Link to="/inventory" className="text-xs text-zinc-400 hover:text-white">
            חזרה לעיון במלאי הרכבים
          </Link>
        </div>
      </div>
    </div>
  );
}

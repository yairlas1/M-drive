import { Link } from 'react-router-dom';
import { CarFront, ArrowLeft } from 'lucide-react';
import { Vehicle, VEHICLE_STATUS_LABELS, formatCurrencyILS, formatNumber } from '../types/mdrive';

interface VehicleCardProps {
  vehicle: Vehicle;
}

export function VehicleCard({ vehicle }: VehicleCardProps) {
  const isSold = vehicle.status === 'sold';
  const isReserved = vehicle.status === 'reserved';

  return (
    <Link
      to={`/inventory/${vehicle.id}`}
      className="group flex flex-col bg-zinc-900/90 border border-zinc-800/90 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-700"
    >
      <div className="relative aspect-[4/3] w-full bg-zinc-950 overflow-hidden">
        {vehicle.mainImageUrl ? (
          <img
            src={vehicle.mainImageUrl}
            alt={`${vehicle.make} ${vehicle.model} ${vehicle.year}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 text-zinc-600 gap-2">
            <CarFront className="w-10 h-10 text-zinc-700" />
            <span className="text-xs font-medium text-zinc-500">{vehicle.make} {vehicle.model}</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
        {(isSold || isReserved) && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-zinc-950/90 border border-zinc-700 text-xs font-semibold text-zinc-100">
            {VEHICLE_STATUS_LABELS[vehicle.status]}
          </div>
        )}
      </div>

      <div className="flex flex-col flex-1 p-5 gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-zinc-400 font-medium truncate">
              {vehicle.make}
            </p>
            <h3 className="text-lg font-bold text-white font-display truncate">
              {vehicle.model} {vehicle.trim ? vehicle.trim : ''}
            </h3>
          </div>
          <p className="text-lg font-bold text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
            {formatCurrencyILS(vehicle.price)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 tabular-nums">
          <span>שנה {vehicle.year}</span>
          <span aria-hidden="true">·</span>
          <span>{formatNumber(vehicle.mileage)} ק״מ</span>
          <span aria-hidden="true">·</span>
          <span>יד {vehicle.hand}</span>
          <span aria-hidden="true">·</span>
          <span>{vehicle.transmission}</span>
        </div>

        <div className="pt-3 mt-auto border-t border-zinc-800/80 flex items-center justify-between text-xs text-zinc-300">
          <span>{vehicle.fuelType}{vehicle.engineVolume ? ` · ${vehicle.engineVolume}` : ''}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 group-hover:text-emerald-300 transition-colors">
            למפרט המלא
            <ArrowLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}

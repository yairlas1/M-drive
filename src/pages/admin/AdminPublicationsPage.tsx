import React, { useEffect, useState } from 'react';
import { Plus, Megaphone } from 'lucide-react';
import {
  fetchAllPublications,
  fetchPublicVehicles,
  createPublication,
  updatePublication,
} from '../../services/firestoreService';
import {
  Publication,
  PublicationChannel,
  PublicationStatus,
  Vehicle,
  PUBLICATION_CHANNEL_LABELS,
  PUBLICATION_STATUS_LABELS,
  formatCurrencyILS,
} from '../../types/mdrive';

export function AdminPublicationsPage() {
  const [publications, setPublications] = useState<Publication[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [channel, setChannel] = useState<PublicationChannel>('yad2');
  const [budget, setBudget] = useState(1000);
  const [adCopy, setAdCopy] = useState('');
  const [status, setStatus] = useState<PublicationStatus>('active');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [pubs, vehs] = await Promise.all([fetchAllPublications(100), fetchPublicVehicles(80)]);
      setPublications(pubs);
      setVehicles(vehs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const veh = vehicles.find((v) => v.id === vehicleId);
      await createPublication({
        title: title.trim(),
        vehicleId: vehicleId || undefined,
        vehicleTitle: veh ? `${veh.make} ${veh.model} (${veh.year})` : undefined,
        channel,
        adCopy: adCopy.trim() || undefined,
        budget: Number(budget || 0),
        leadsCount: 0,
        status,
        startDate,
      });
      setTitle('');
      setAdCopy('');
      setShowAdd(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (pub: Publication, updates: Partial<Publication>) => {
    await updatePublication(pub, updates);
    setPublications((prev) => prev.map((p) => (p.id === pub.id ? { ...p, ...updates } : p)));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">מעקב אחר קמפיינים, מודעות רכב בלוחות ורשתות חברתיות, תקציב ולידים.</p>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          פרסום / קמפיין חדש
        </button>
      </div>

      {showAdd && (
        <form onSubmit={(e) => void handleCreate(e)} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold font-display text-slate-900">
            <Megaphone className="w-4 h-4 text-emerald-600" />
            <span>הגדרת פרסום חדש</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">כותרת הפרסום *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="קמפיין רכבי פנאי יוקרתיים"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">ערוץ פרסום</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PublicationChannel)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PUBLICATION_CHANNEL_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">רכב מקושר (אופציונלי)</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="">קמפיין כללי למגרש</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.year})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">תקציב (₪)</label>
              <input
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">תאריך התחלה</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">סטטוס</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PublicationStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {Object.entries(PUBLICATION_STATUS_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={2}
            placeholder="נוסח מודעה / טקסט שיווקי..."
            value={adCopy}
            onChange={(e) => setAdCopy(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm resize-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'שומר...' : 'שמור פרסום'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען פרסומים...</div>
        ) : publications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">טרם הוגדרו פרסומים או קמפיינים.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">כותרת</th>
                  <th className="px-4 py-3">ערוץ</th>
                  <th className="px-4 py-3">רכב מקושר</th>
                  <th className="px-4 py-3">תקציב</th>
                  <th className="px-4 py-3">לידים שנמדדו</th>
                  <th className="px-4 py-3">סטטוס</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publications.map((pub) => (
                  <tr key={pub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{pub.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{PUBLICATION_CHANNEL_LABELS[pub.channel]}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{pub.vehicleTitle || 'כללי'}</td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">{formatCurrencyILS(pub.budget)}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min={0}
                        defaultValue={pub.leadsCount}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isInteger(val) && val !== pub.leadsCount) {
                            void handleUpdate(pub, { leadsCount: val });
                          }
                        }}
                        className="w-20 px-2 py-1 rounded border border-slate-200 text-xs tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={pub.status}
                        onChange={(e) => void handleUpdate(pub, { status: e.target.value as PublicationStatus })}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                      >
                        {Object.entries(PUBLICATION_STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

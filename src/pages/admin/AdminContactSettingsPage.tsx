import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Phone, Mail, MapPin, Clock, MessageCircle } from 'lucide-react';
import { saveSiteContactSettings } from '../../services/firestoreService';
import { useSiteSettings } from '../../contexts/SiteSettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  DEFAULT_CONTACT_SETTINGS,
  formatIsraeliWhatsAppUrl,
  type SiteContactSettings,
} from '../../types/mdrive';

export function AdminContactSettingsPage() {
  const { isAdmin } = useAuth();
  const { contactSettings, refreshContactSettings } = useSiteSettings();
  const [form, setForm] = useState<SiteContactSettings>(DEFAULT_CONTACT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm(contactSettings);
  }, [contactSettings]);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        עמוד זה זמין למנהל מערכת בלבד.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await saveSiteContactSettings(form);
      await refreshContactSettings();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירת פרטי יצירת הקשר.');
    } finally {
      setSaving(false);
    }
  };

  const whatsappPreviewUrl = formatIsraeliWhatsAppUrl(form.whatsappPhone || form.phone);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <div className="space-y-1 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold font-display text-slate-900">עריכת פרטי יצירת קשר של האתר</h2>
          <p className="text-xs text-slate-500">
            השינויים נשמרים במסד הנתונים ומתעדכנים מיידית בדף יצירת הקשר, בתחתית האתר ובדפי הרכבים.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {saved && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>פרטי יצירת הקשר עודכנו בהצלחה באתר הלקוחות.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 block">שם אולם התצוגה *</label>
              <input
                type="text"
                required
                value={form.showroomName}
                onChange={(e) => setForm({ ...form, showroomName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 block">כתובת מלאה *</label>
              <input
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">טלפון מוקד מכירות *</label>
              <input
                type="tel"
                required
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="03-000-0000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">מספר WhatsApp ללקוחות (אופציונלי)</label>
              <input
                type="tel"
                dir="ltr"
                value={form.whatsappPhone || ''}
                onChange={(e) => setForm({ ...form, whatsappPhone: e.target.value })}
                placeholder="050-0000000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 block">דואר אלקטרוני *</label>
              <input
                type="email"
                required
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">שעות פעילות א׳–ה׳ *</label>
              <input
                type="text"
                required
                value={form.hoursWeekdays}
                onChange={(e) => setForm({ ...form, hoursWeekdays: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">שעות פעילות יום ו׳ *</label>
              <input
                type="text"
                required
                value={form.hoursFriday}
                onChange={(e) => setForm({ ...form, hoursFriday: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 block">הערת תיאום פגישות (אופציונלי)</label>
              <input
                type="text"
                value={form.appointmentNote || ''}
                onChange={(e) => setForm({ ...form, appointmentNote: e.target.value })}
                placeholder="למשל: ניתן לתאם נסיעת מבחן מראש גם בשעות הערב."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'שומר שינויים...' : 'שמור פרטי יצירת קשר'}
            </button>
          </div>
        </form>
      </div>

      {/* Live Preview Card */}
      <div className="lg:col-span-5 rounded-xl bg-zinc-950 text-zinc-100 border border-zinc-800 p-6 space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-emerald-400">תצוגה מקדימה באתר הלקוחות</p>
          <h3 className="text-lg font-bold font-display text-white">{form.showroomName || 'אולם התצוגה M DRIVE'}</h3>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-white">כתובת</p>
              <p className="text-zinc-400">{form.address}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-white">טלפון</p>
              <p className="text-zinc-300 tabular-nums" dir="ltr">{form.phone}</p>
            </div>
          </div>

          {(form.whatsappPhone || whatsappPreviewUrl) && (
            <div className="flex items-start gap-3">
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-white">WhatsApp ישיר</p>
                <p className="text-zinc-300 tabular-nums" dir="ltr">
                  {form.whatsappPhone || form.phone}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-white">אימייל</p>
              <p className="text-zinc-300" dir="ltr">{form.email}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-white">שעות פעילות</p>
              <p className="text-zinc-400">{form.hoursWeekdays} · {form.hoursFriday}</p>
              {form.appointmentNote && (
                <p className="text-xs text-zinc-500 mt-1">{form.appointmentNote}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

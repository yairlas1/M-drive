import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { submitLead } from '../services/firestoreService';
import type { LeadSource } from '../types/mdrive';

interface InquiryFormProps {
  vehicleId?: string;
  vehicleTitle?: string;
  source?: LeadSource;
  publicationId?: string;
  title?: string;
  subtitle?: string;
}

export function InquiryForm({
  vehicleId,
  vehicleTitle,
  source = 'vehicle_inquiry',
  publicationId,
  title = 'השאירו פרטים ונחזור אליכם',
  subtitle = 'צוות היועצים של M DRIVE ייצור עמכם קשר בהקדם.',
}: InquiryFormProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const id = await submitLead({
        fullName,
        phone,
        email: email.trim() || undefined,
        message: message.trim() || undefined,
        vehicleId,
        vehicleTitle,
        publicationId,
        source,
      });
      setSubmittedId(id);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשליחת הפנייה.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <div className="p-6 rounded-xl bg-emerald-950/30 border border-emerald-500/40 space-y-3">
        <div className="flex items-center gap-2.5 text-emerald-400">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <h3 className="font-bold font-display text-lg">הפנייה נשמרה בהצלחה</h3>
        </div>
        <p className="text-sm text-zinc-300 leading-relaxed">
          תודה {fullName}. הפנייה שלך נקלטה במערכת M DRIVE ונציג יחזור אליך בהקדם.
        </p>
        <button
          type="button"
          onClick={() => setSubmittedId(null)}
          className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
        >
          שלח פנייה נוספת
        </button>
      </div>
    );
  }

  return (
      <form onSubmit={(e) => void handleSubmit(e)} autoComplete="off" className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-lg font-bold font-display text-white">{title}</h3>
        <p className="text-xs text-zinc-400">{subtitle}</p>
      </div>

      {vehicleTitle && (
        <div className="px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-300">
          נושא הפנייה: <span className="font-semibold text-white">{vehicleTitle}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-300 block">שם מלא *</label>
        <input
          type="text"
          name="inquiry_visitor_name"
          autoComplete="off"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="שם פרטי ומשפחה"
          className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-300 block">טלפון נייד *</label>
        <input
          type="tel"
          name="inquiry_visitor_phone"
          autoComplete="off"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="050-0000000"
          className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-300 block">אימייל (אופציונלי)</label>
        <input
          type="email"
          name="inquiry_visitor_email"
          autoComplete="off"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email@example.com"
          className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-300 block">הודעה / שאלה</label>
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="מועד נוח לתיאום פגישה, בקשת בדיקה או שאלות נוספות..."
          className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500 resize-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
      >
        <Send className="w-4 h-4" />
        {submitting ? 'שולח פנייה...' : 'שלח התעניינות'}
      </button>
    </form>
  );
}

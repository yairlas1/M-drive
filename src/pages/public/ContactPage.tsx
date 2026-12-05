import { MapPin, Phone, Clock, Mail, MessageCircle } from 'lucide-react';
import { InquiryForm } from '../../components/InquiryForm';
import { useSiteSettings } from '../../contexts/SiteSettingsContext';
import { formatIsraeliWhatsAppUrl, formatPhoneTelHref } from '../../types/mdrive';

export function ContactPage() {
  const { contactSettings } = useSiteSettings();
  const phoneHref = formatPhoneTelHref(contactSettings.phone);
  const whatsappUrl = contactSettings.whatsappPhone
    ? formatIsraeliWhatsAppUrl(
        contactSettings.whatsappPhone,
        'שלום צוות M DRIVE, אשמח לקבל פרטים נוספים.'
      )
    : '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-10">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-semibold text-emerald-400">יצירת קשר</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display text-white">דברו איתנו ישירות</h1>
        <p className="text-sm text-zinc-400">
          {contactSettings.showroomName} פתוח לפגישות ייעוץ, נסיעות מבחן והערכות טרייד-אין.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-6 space-y-5">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">{contactSettings.showroomName}</h3>
                <p className="text-sm text-zinc-400">{contactSettings.address}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">מוקד מכירות וייעוץ</h3>
                {phoneHref ? (
                  <a
                    href={phoneHref}
                    dir="ltr"
                    className="text-sm text-zinc-300 hover:text-emerald-400 transition-colors tabular-nums"
                  >
                    {contactSettings.phone}
                  </a>
                ) : (
                  <p className="text-sm text-zinc-400 tabular-nums" dir="ltr">
                    {contactSettings.phone}
                  </p>
                )}
              </div>
            </div>
            {whatsappUrl && (
              <div className="flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white">WhatsApp ישיר</h3>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 transition-colors tabular-nums"
                    dir="ltr"
                  >
                    {contactSettings.whatsappPhone}
                  </a>
                </div>
              </div>
            )}
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">דואר אלקטרוני</h3>
                <a
                  href={`mailto:${contactSettings.email}`}
                  className="text-sm text-zinc-300 hover:text-emerald-400 transition-colors"
                  dir="ltr"
                >
                  {contactSettings.email}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">שעות פעילות</h3>
                <p className="text-sm text-zinc-400">
                  {contactSettings.hoursWeekdays} · {contactSettings.hoursFriday}
                </p>
                {contactSettings.appointmentNote && (
                  <p className="text-xs text-zinc-500 mt-1">{contactSettings.appointmentNote}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
          <InquiryForm
            source="contact_form"
            title="שליחת הודעה לצוות M DRIVE"
            subtitle="הפנייה תישמר במערכת הלידים ותטופל על ידי נציג מכירות"
          />
        </div>
      </div>
    </div>
  );
}

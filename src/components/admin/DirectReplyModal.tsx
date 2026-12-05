import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  MessageCircle,
  Mail,
  Phone,
  Copy,
  Check,
  Clock,
} from 'lucide-react';
import {
  formatCurrencyILS,
  formatIsraeliWhatsAppUrl,
  formatPhoneTelHref,
} from '../../types/mdrive';

export type DirectReplyItemType = 'lead' | 'trade_in' | 'financing';

interface StatusOption {
  value: string;
  label: string;
}

interface DirectReplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemType: DirectReplyItemType;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  contextTitle: string;
  customerNotes?: string;
  initialStatus: string;
  statusOptions: StatusOption[];
  initialEstimatedOffer?: number;
  initialReply?: string;
  lastRepliedAt?: string;
  lastRepliedByName?: string;
  onSaveReply: (payload: {
    replyText: string;
    status: string;
    estimatedOffer?: number;
  }) => Promise<void>;
}

export function DirectReplyModal({
  isOpen,
  onClose,
  itemType,
  customerName,
  customerPhone,
  customerEmail,
  contextTitle,
  customerNotes,
  initialStatus,
  statusOptions,
  initialEstimatedOffer,
  initialReply,
  lastRepliedAt,
  lastRepliedByName,
  onSaveReply,
}: DirectReplyModalProps) {
  const [replyText, setReplyText] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [estimatedOfferStr, setEstimatedOfferStr] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setReplyText(initialReply || '');
    setStatus(initialStatus);
    setEstimatedOfferStr(
      initialEstimatedOffer !== undefined && initialEstimatedOffer > 0
        ? String(initialEstimatedOffer)
        : ''
    );
    setError(null);
    setSavedSuccess(false);
    setCopied(false);
  }, [isOpen, initialReply, initialStatus, initialEstimatedOffer]);

  if (!isOpen) return null;

  const firstName = customerName.trim().split(' ')[0] || customerName;
  const offerValue =
    estimatedOfferStr.trim() !== '' && Number(estimatedOfferStr) >= 0
      ? Number(estimatedOfferStr)
      : undefined;

  const templates: Array<{ label: string; text: string }> =
    itemType === 'trade_in'
      ? [
          {
            label: 'הצעת שווי ראשונית',
            text: `שלום ${firstName}, תודה שפנית ל-M DRIVE בנוגע לטרייד-אין (${contextTitle}).${
              offerValue !== undefined
                ? ` הערכת השווי הראשונית שלנו לרכב שלך היא כ-${formatCurrencyILS(offerValue)} בכפוף לבדיקה באולם התצוגה.`
                : ' נשמח לתת לך הערכת שווי מעודכנת לאחר בדיקה קצרה.'
            } מתי נוח לך להגיע לתצוגה?`,
          },
          {
            label: 'תיאום בדיקת שמאות',
            text: `שלום ${firstName}, קיבלנו את פרטי הרכב שלך ב-M DRIVE. נשמח לתאם איתך בדיקה קצרה באולם התצוגה כדי לתת לך את ההצעה המשתלמת ביותר לטרייד-אין.`,
          },
          {
            label: 'בקשת פרטים ותמונות',
            text: `שלום ${firstName}, נשמח להשלים הצעת טרייד-אין מדויקת עבורך (${contextTitle}). תוכל לשלוח לנו מספר תמונות של הרכב והיסטוריית טיפולים?`,
          },
        ]
      : itemType === 'financing'
      ? [
          {
            label: 'אישור עקרוני ראשוני',
            text: `שלום ${firstName}, בדקנו את בקשת המימון שלך ב-M DRIVE עבור ${contextTitle}. יש לנו מסלול מימון מתאים עבורך — מתי נוח לך שנדבר ונעבור על הפרטים?`,
          },
          {
            label: 'תיאום שיחת יועץ מימון',
            text: `שלום ${firstName}, פנייתך למימון ב-M DRIVE התקבלה ונמצאת בטיפול. נציג מימון זמין עבורך לשיחה קצרה להתאמת התשלום החודשי הנוח ביותר.`,
          },
          {
            label: 'השלמת פרטים לבדיקה',
            text: `שלום ${firstName}, כדי להשלים את בדיקת המימון המהירה ב-M DRIVE, נשמח לאמת איתך עוד מספר פרטים קצרים בטלפון או בוואטסאפ.`,
          },
        ]
      : [
          {
            label: 'הרכב זמין — תיאום פגישה',
            text: `שלום ${firstName}, תודה שפנית ל-M DRIVE לגבי ${contextTitle}. הרכב זמין באולם התצוגה ונשמח לתאם לך הגעה ונסיעת מבחן. מתי נוח לך?`,
          },
          {
            label: 'חזרה טלפונית',
            text: `שלום ${firstName}, קיבלנו את פנייתך באתר M DRIVE. ניסינו להשיגך — נשמח לשוחח ולענות על כל שאלה בשעה שנוחה לך.`,
          },
          {
            label: 'שליחת מפרט והצעה',
            text: `שלום ${firstName}, בהמשך לפנייתך ל-M DRIVE, אשמח לשלוח לך מפרט מלא, בדיקה ואפשרויות מימון מותאמות.`,
          },
        ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) {
      setError('נא להזין תוכן תגובה לפני השמירה.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedSuccess(false);
    try {
      await onSaveReply({
        replyText: replyText.trim(),
        status,
        estimatedOffer: itemType === 'trade_in' ? offerValue : undefined,
      });
      setSavedSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בשמירת התגובה.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!replyText.trim()) return;
    try {
      await navigator.clipboard.writeText(replyText.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const whatsappUrl = formatIsraeliWhatsAppUrl(customerPhone, replyText);
  const telHref = formatPhoneTelHref(customerPhone);
  const mailtoHref = customerEmail
    ? `mailto:${customerEmail}?subject=${encodeURIComponent(`מענה לפנייתך ב-M DRIVE — ${contextTitle}`)}&body=${encodeURIComponent(replyText)}`
    : '';

  const typeHeading =
    itemType === 'trade_in'
      ? 'מענה להצעת טרייד-אין'
      : itemType === 'financing'
      ? 'מענה לבקשת מימון'
      : 'מענה ישיר לליד';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
    >
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <p className="text-xs font-semibold text-emerald-600">{typeHeading}</p>
            <h2 className="text-lg font-bold font-display text-slate-900">
              {customerName} · <span className="tabular-nums text-slate-600">{customerPhone}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלון תגובה"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {/* Customer Context */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">{contextTitle}</span>
              {customerEmail && (
                <span className="text-slate-500 font-mono" dir="ltr">
                  {customerEmail}
                </span>
              )}
            </div>
            {customerNotes && (
              <p className="text-slate-600 leading-relaxed whitespace-pre-line border-t border-slate-200 pt-2">
                הודעת הלקוח: {customerNotes}
              </p>
            )}
            {lastRepliedAt && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 pt-1">
                <Clock className="w-3.5 h-3.5" />
                <span>
                  תגובה אחרונה נשמרה ב-{new Date(lastRepliedAt).toLocaleString('he-IL')}
                  {lastRepliedByName ? ` על ידי ${lastRepliedByName}` : ''}
                </span>
              </div>
            )}
          </div>

          {/* Status and optional Trade-In valuation */}
          <div className={`grid grid-cols-1 ${itemType === 'trade_in' ? 'sm:grid-cols-2' : ''} gap-4`}>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">עדכון סטטוס</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {itemType === 'trade_in' && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">הערכת שווי מגרש (₪)</label>
                <input
                  type="number"
                  min={0}
                  value={estimatedOfferStr}
                  onChange={(e) => setEstimatedOfferStr(e.target.value)}
                  placeholder="לדוגמה: 72000"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}
          </div>

          {/* Quick Reply Templates */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 block">תבניות מענה מהיר</span>
            <div className="flex flex-wrap gap-2">
              {templates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setReplyText(tpl.text)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-medium text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reply Composer */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">תוכן התגובה ללקוח *</label>
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!replyText.trim()}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'הועתק' : 'העתק הודעה'}
              </button>
            </div>
            <textarea
              rows={5}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="כתבו כאן את תשובת הצוות ללקוח..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-500 leading-relaxed"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {savedSuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              התגובה נשמרה ותועדה בהיסטוריית ה-CRM של הפנייה. ניתן לשלוח כעת ישירות ב-WhatsApp או באימייל.
            </div>
          )}

          {/* Save + Direct Dispatch Bar */}
          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {saving ? 'שומר תגובה...' : 'שמור תגובה במערכת'}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  שלח ב-WhatsApp
                </a>
              )}
              {mailtoHref && (
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  שלח באימייל
                </a>
              )}
              {telHref && (
                <a
                  href={telHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  חיוג
                </a>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

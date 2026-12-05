import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, CheckCircle2 } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-xs font-semibold text-emerald-400">אודות M DRIVE</p>
          <h1 className="text-3xl sm:text-5xl font-extrabold font-display text-white leading-tight">
            מגרש רכבים בסטנדרט של אולם תצוגה מוסדר
          </h1>
          <p className="text-base text-zinc-300 leading-relaxed">
            M DRIVE הוקמה מתוך מטרה להפוך את תהליך רכישת הרכב לחוויה מקצועית, בטוחה ושקופה לחלוטין. כל רכב שנכנס למגרש עובר סינון קפדני, בדיקת שלדה ומערכות מקיפה והשבחה לפני שהוא מוצג ללקוחותינו.
          </p>
          <ul className="space-y-3 text-sm text-zinc-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>שקיפות מלאה על היסטוריית טיפולים, יד וקילומטראז׳ אמיתי</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>בדיקה מקצועית מתועדת ואחריות מוגדרת בכתב</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>ליווי בנקאי, אפשרויות מימון עד 100% ועסקאות טרייד-אין</span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to="/inventory"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
            >
              למלאי הרכבים
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center px-5 py-3 rounded-lg border border-zinc-700 hover:border-zinc-500 text-zinc-200 text-sm font-semibold transition-colors"
            >
              צרו קשר עם היועצים
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
            <img
              src="/src/assets/images/mdrive_about_atelier_1796496404707.jpg"
              alt="מתחם הייעוץ של M DRIVE"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-800 pt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="p-6 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="text-lg font-bold font-display text-white">בחירת מלאי קפדנית</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            אנו קולטים רכבים שמורים בלבד שעברו בדיקת היסטוריה ואימות נתונים טכניים.
          </p>
        </div>
        <div className="p-6 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="text-lg font-bold font-display text-white">ייעוץ מותאם תקציב</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            התאמת דגם ומסלול מימון המותאם בדיוק לצרכים המשפחתיים והכלכליים שלכם.
          </p>
        </div>
        <div className="p-6 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="text-lg font-bold font-display text-white">שירות גם לאחר המסירה</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            זמינות מתמשכת של צוות M DRIVE לייעוץ, ביטוח, טיפולים ושדרוג עתידי.
          </p>
        </div>
      </div>
    </div>
  );
}

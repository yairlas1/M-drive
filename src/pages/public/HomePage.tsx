import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Landmark, ArrowLeftRight, CarFront } from 'lucide-react';
import { fetchPublicVehicles } from '../../services/firestoreService';
import { VehicleCard } from '../../components/VehicleCard';
import { useAuth } from '../../contexts/AuthContext';
import type { Vehicle } from '../../types/mdrive';

export function HomePage() {
  const { isStaffOrAdmin } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPublicVehicles(12)
      .then((list) => {
        if (!active) return;
        const available = list.filter((v) => v.status !== 'sold');
        const featured = available.filter((v) => v.featured);
        setVehicles((featured.length ? featured : available).slice(0, 6));
      })
      .catch(() => {
        // Fallback to empty state without uncaught promise rejection
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="divide-y divide-zinc-900">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wider text-emerald-400">
              אולם תצוגה ומכירת רכבי איכות
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-display text-white leading-[1.15]">
              סטנדרט חדש של{' '}
              <span className="text-emerald-400">רכבי איכות</span> ושקיפות מלאה
            </h1>
            <p className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl">
              ב-M DRIVE כל רכב נבחר בקפידה, עובר בדיקה טכנית מתועדת ומוצע עם פתרונות מימון מותאמים ואפשרות טרייד-אין מהירה והוגנת.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/inventory"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                לצפייה במלאי הרכבים
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <Link
                to="/trade-in"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-zinc-100 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                הערכת טרייד-אין
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
              <img
                src="/src/assets/images/mdrive_hero_showroom_1796496403318.jpg"
                alt="אולם התצוגה של M DRIVE"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-5 right-5 left-5 flex items-center justify-between text-xs text-zinc-300">
                <span className="font-semibold text-white">אולם התצוגה M DRIVE</span>
                <span className="text-emerald-400 font-medium">שקיפות · אחריות · מימון</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Inventory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-white">רכבים נבחרים במלאי</h2>
            <p className="text-sm text-zinc-400">מלאי חי המתעדכן ישירות מאולם התצוגה שלנו</p>
          </div>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
          >
            לכל המלאי
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-xl bg-zinc-900/60 border border-zinc-800 animate-pulse" />
            ))}
          </div>
        ) : vehicles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {vehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-10 text-center space-y-4">
            <CarFront className="w-10 h-10 text-zinc-600 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold font-display text-white">המלאי מתעדכן בקרוב</h3>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                טרם פורסמו רכבים זמינים בקטלוג הפומבי. ניתן להשאיר פנייה ונציג יחזור אליכם עם רכבים המתאימים לדרישה.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                to="/inquiry"
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
              >
                שלח בקשת חיפוש רכב
              </Link>
              {isStaffOrAdmin && (
                <Link
                  to="/admin/vehicles/new"
                  className="px-5 py-2.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-zinc-200 text-sm font-semibold transition-colors"
                >
                  הוסף רכב ראשון במערכת הניהול
                </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Financing & Trade-in Split Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 overflow-hidden flex flex-col">
          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-950">
            <img
              src="/src/assets/images/mdrive_financing_studio_1796496405190.jpg"
              alt="פתרונות מימון M DRIVE"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                <Landmark className="w-4 h-4" />
                <span>מסלולי מימון מותאמים אישית</span>
              </div>
              <h3 className="text-2xl font-bold font-display text-white">מחשבון ובקשת מימון מהירה</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                חשבו החזר חודשי משוער והגישו בקשה לאישור עקרוני בפריסה נוחה של עד 100 תשלומים מול גופי המימון המובילים.
              </p>
            </div>
            <div>
              <Link
                to="/financing"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
              >
                לבקשת מימון
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 overflow-hidden flex flex-col">
          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-950">
            <img
              src="/src/assets/images/mdrive_tradein_inspection_1796496405122.jpg"
              alt="מחלקת טרייד-אין M DRIVE"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
                <ArrowLeftRight className="w-4 h-4" />
                <span>שדרוג רכב במקום אחד</span>
              </div>
              <h3 className="text-2xl font-bold font-display text-white">טרייד-אין והערכת שווי הוגנת</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                הזינו את פרטי הרכב הנוכחי שלכם וקבלו הערכת שווי מקצועית ושקופה כמקדמה לרכב הבא שלכם מתוך מלאי M DRIVE.
              </p>
            </div>
            <div>
              <Link
                to="/trade-in"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-zinc-700 hover:border-emerald-500 text-white text-sm font-semibold transition-colors"
              >
                להגשת בקשת טרייד-אין
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Standards Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>01. שקיפות והיסטוריה מלאה</span>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            כל רכב במגרש מוצג עם מפרט טכני מדויק, היסטוריית בעלות ובדיקת מכון מסודרת לפני מסירה.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
            <Landmark className="w-4 h-4" />
            <span>02. מעטפת מימון ובנקאות</span>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            ליווי אישי באישור עסקאות מימון מול בנקים וחברות מימון מובילות בתנאים תחרותיים.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
            <ArrowLeftRight className="w-4 h-4" />
            <span>03. העברת בעלות במקום</span>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            טיפול מלא ברישוי, העברת בעלות, סילוק שעבודים וליווי אישי עד יציאתכם לדרך.
          </p>
        </div>
      </section>
    </div>
  );
}

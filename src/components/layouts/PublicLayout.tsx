import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X, Shield, Phone, Mail, MapPin, Lock } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useSiteSettings } from '../../contexts/SiteSettingsContext';
import { formatPhoneTelHref } from '../../types/mdrive';

const PUBLIC_NAV = [
  { to: '/inventory', label: 'מלאי רכבים' },
  { to: '/financing', label: 'בקשת מימון' },
  { to: '/trade-in', label: 'טרייד אין' },
  { to: '/about', label: 'אודות' },
  { to: '/contact', label: 'יצירת קשר' },
];

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isStaffOrAdmin } = useAuth();
  const { contactSettings } = useSiteSettings();
  const phoneHref = formatPhoneTelHref(contactSettings.phone);

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100" dir="rtl">
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <BrandLogo to="/" size="md" onDark />

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-300">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                    isActive
                      ? 'text-white border-emerald-500'
                      : 'text-zinc-300 border-transparent hover:text-white hover:border-zinc-700'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Primary action + mobile menu toggle */}
          <div className="flex items-center gap-3 shrink-0">
            {isStaffOrAdmin ? (
              <Link
                to="/admin"
                className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                מערכת ניהול
              </Link>
            ) : (
              <Link
                to="/inquiry"
                className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                תיאום פגישה
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'סגור תפריט' : 'פתח תפריט'}
              className="md:hidden p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-900 min-w-[44px] min-h-[44px] inline-flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-zinc-800 bg-zinc-950 px-4 py-4 space-y-2">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-zinc-900 text-emerald-400' : 'text-zinc-200 hover:bg-zinc-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-zinc-800 flex flex-col gap-2">
              {isStaffOrAdmin ? (
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold text-center"
                >
                  מערכת ניהול
                </Link>
              ) : (
                <Link
                  to="/inquiry"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold text-center"
                >
                  תיאום פגישה
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-zinc-800/80 bg-zinc-950 text-zinc-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3 md:col-span-2">
            <BrandLogo to="/" size="md" onDark />
            <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
              אולם תצוגה ומגרש רכבים מוביל לרכבי איכות ויוקרה. שקיפות מלאה, בדיקות קפדניות, פתרונות מימון מותאמים ושירות טרייד-אין מקצועי.
            </p>
          </div>
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-white">ניווט מהיר</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/inventory" className="hover:text-white transition-colors">מלאי רכבים</Link></li>
              <li><Link to="/financing" className="hover:text-white transition-colors">בקשת מימון</Link></li>
              <li><Link to="/trade-in" className="hover:text-white transition-colors">בקשת טרייד אין</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">אודות M DRIVE</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">יצירת קשר</Link></li>
            </ul>
          </div>
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-white">פרטי התקשרות</h4>
            <ul className="space-y-2 text-sm">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{contactSettings.address}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                {phoneHref ? (
                  <a href={phoneHref} dir="ltr" className="hover:text-white transition-colors tabular-nums">
                    {contactSettings.phone}
                  </a>
                ) : (
                  <span dir="ltr">{contactSettings.phone}</span>
                )}
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                <a
                  href={`mailto:${contactSettings.email}`}
                  dir="ltr"
                  className="hover:text-white transition-colors truncate"
                >
                  {contactSettings.email}
                </a>
              </li>
              <li className="pt-1 text-xs text-zinc-500">
                {contactSettings.hoursWeekdays} · {contactSettings.hoursFriday}
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-zinc-900 px-4 sm:px-6 py-5 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} M DRIVE. כל הזכויות שמורות.</span>
          <div className="flex items-center gap-2">
            <span>שירות ומכירת רכב מקצועית</span>
            <Link
              to="/admin/login"
              aria-label="כניסת הנהלה"
              title="כניסת הנהלה"
              className="text-zinc-700 hover:text-zinc-400 transition-colors p-1"
            >
              <Lock className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

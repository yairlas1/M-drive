import { useState } from 'react';
import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Car,
  PlusCircle,
  Users,
  ContactRound,
  Inbox,
  ArrowLeftRight,
  Landmark,
  Handshake,
  Megaphone,
  BarChart3,
  ShieldCheck,
  PhoneCall,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS } from '../../types/mdrive';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', end: true, label: 'לוח בקרה', icon: LayoutDashboard },
  { to: '/admin/inventory', end: false, label: 'ניהול מלאי', icon: Car },
  { to: '/admin/vehicles/new', end: false, label: 'הוספת רכב', icon: PlusCircle },
  { to: '/admin/leads', end: false, label: 'לידים', icon: Inbox },
  { to: '/admin/customers', end: false, label: 'ניהול לקוחות', icon: Users },
  { to: '/admin/crm', end: false, label: 'CRM ומעקב', icon: ContactRound },
  { to: '/admin/trade-in', end: false, label: 'טרייד אין', icon: ArrowLeftRight },
  { to: '/admin/financing', end: false, label: 'בקשות מימון', icon: Landmark },
  { to: '/admin/deals', end: false, label: 'עסקאות והוצאות', icon: Handshake },
  { to: '/admin/publications', end: false, label: 'ניהול פרסומים', icon: Megaphone },
  { to: '/admin/reports', end: false, label: 'דוחות', icon: BarChart3 },
  { to: '/admin/contact-settings', end: false, label: 'פרטי יצירת קשר', icon: PhoneCall, adminOnly: true },
  { to: '/admin/users', end: false, label: 'משתמשים והרשאות', icon: ShieldCheck, adminOnly: true },
];

export function AdminLayout() {
  const { user, profile, authReady, isStaffOrAdmin, isAdmin, signOutUser } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copiedCustomerUrl, setCopiedCustomerUrl] = useState(false);
  const location = useLocation();

  const handleCopyCustomerLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/`);
      setCopiedCustomerUrl(true);
      setTimeout(() => setCopiedCustomerUrl(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-700" dir="rtl">
        <div className="text-sm font-medium">מאמת הרשאות גישה למערכת הניהול...</div>
      </div>
    );
  }

  if (!user || !isStaffOrAdmin) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  const activeNavItem =
    ADMIN_NAV_ITEMS.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))) ||
    ADMIN_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex" dir="rtl">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-l border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 bg-zinc-950 flex items-center justify-between shrink-0">
          <Link to="/admin" className="inline-flex items-baseline gap-1 font-display font-extrabold text-xl" dir="ltr">
            <span className="text-emerald-500">M</span>
            <span className="text-white">DRIVE</span>
          </Link>
          <span className="text-[11px] font-medium text-zinc-400">ניהול</span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {ADMIN_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{profile?.displayName || user.email}</p>
            <p className="text-slate-500 truncate">{profile ? ROLE_LABELS[profile.role] : 'צוות'}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              לאתר
            </Link>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              יציאה
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
            <div className="h-16 px-4 bg-zinc-950 flex items-center justify-between">
              <span className="inline-flex items-baseline gap-1 font-display font-extrabold text-xl" dir="ltr">
                <span className="text-emerald-500">M</span>
                <span className="text-white">DRIVE</span>
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-2 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {ADMIN_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 flex items-center gap-2">
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="flex-1 text-center px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
              >
                אתר הלקוחות
              </Link>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 cursor-pointer"
              >
                יציאה
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="פתח תפריט ניהול"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 min-w-[44px] min-h-[44px] inline-flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">ניהול M DRIVE</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-slate-900 truncate">{activeNavItem.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyCustomerLink()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedCustomerUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  הקישור הועתק
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  העתק קישור ללקוחות
                </>
              )}
            </button>
            <Link
              to="/admin/vehicles/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              הוסף רכב למלאי
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

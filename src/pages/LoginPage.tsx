import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Shield, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

export function LoginPage() {
  const {
    user,
    profile,
    authReady,
    isStaffOrAdmin,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signOutUser,
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fromPath = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  useEffect(() => {
    if (!authReady || !user || !profile) return;
    if (isStaffOrAdmin) {
      navigate(fromPath && fromPath.startsWith('/admin') ? fromPath : '/admin', { replace: true });
    }
  }, [authReady, user, profile, isStaffOrAdmin, navigate, fromPath]);

  const handleGoogle = async () => {
    setSubmitting(true);
    await signInWithGoogle();
    setSubmitting(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    await signInWithEmail(email, password);
    setSubmitting(false);
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-slate-100 text-slate-900"
      dir="rtl"
    >
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo to="/" size="lg" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            חזרה לאתר
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-600 text-xs font-semibold">
              <Shield className="w-4 h-4" />
              <span>כניסה מאובטחת לצוות והנהלה</span>
            </div>
            <h1 className="text-2xl font-bold font-display">כניסה למערכת הניהול</h1>
            <p className="text-sm text-slate-500">
              גישה מורשית למנהלי ומכירות M DRIVE בלבד.
            </p>
          </div>

          {user && !isStaffOrAdmin && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm space-y-3">
              <p className="font-semibold">החשבון {user.email} מחובר ללא הרשאת ניהול.</p>
              <p className="text-xs text-amber-800">
                בקש ממנהל המערכת לשדרג את הרשאתך או התחבר באמצעות חשבון הנהלה מורשה.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-3 py-1.5 rounded bg-amber-900 text-white text-xs font-semibold cursor-pointer"
                >
                  התנתק והחלף חשבון
                </button>
                <Link to="/" className="px-3 py-1.5 rounded border border-amber-300 text-xs font-semibold">
                  חזרה לאתר
                </Link>
              </div>
            </div>
          )}

          {authError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="w-full py-2.5 px-4 rounded-lg border bg-white border-slate-300 text-slate-800 hover:bg-slate-50 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            המשך באמצעות חשבון Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-xs text-slate-400">או באימייל וסיסמה</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium block">כתובת אימייל</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@mdrive.co.il"
                  className="w-full pr-10 pl-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:border-emerald-500 bg-slate-50 border-slate-300 text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium block">סיסמה</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pr-10 pl-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:border-emerald-500 bg-slate-50 border-slate-300 text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'מתחבר...' : 'כניסה למערכת'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

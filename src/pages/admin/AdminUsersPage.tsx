import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { fetchAllUsers, updateUserPermissions } from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { UserProfile, UserRole, ROLE_LABELS } from '../../types/mdrive';

export function AdminUsersPage() {
  const { isAdmin, user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAllUsers(100)
      .then(setUsers)
      .finally(() => setLoading(false));
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        ניהול משתמשים והרשאות פתוח למנהל ראשי בלבד.
      </div>
    );
  }

  const handlePermissionChange = async (
    target: UserProfile,
    role: UserRole,
    canViewProfit: boolean,
    isActive: boolean
  ) => {
    await updateUserPermissions(target, role, canViewProfit, isActive);
    setUsers((prev) =>
      prev.map((u) =>
        u.uid === target.uid
          ? { ...u, role, canViewProfit: role === 'admin' ? true : canViewProfit, isActive }
          : u
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-slate-600">
        <ShieldCheck className="w-4 h-4 text-emerald-600" />
        <span>כאן ניתן לקדם משתמשים רשומים לתפקיד צוות או מנהל ולהגדיר הרשאת צפייה ברווחיות ומחירי קנייה.</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען משתמשים...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">שם</th>
                  <th className="px-4 py-3">אימייל</th>
                  <th className="px-4 py-3">תפקיד</th>
                  <th className="px-4 py-3">חשיפה לרווח ומחירי קנייה</th>
                  <th className="px-4 py-3">סטטוס חשבון</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.uid === user?.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{u.displayName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600" dir="ltr">{u.email}</td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) =>
                            void handlePermissionChange(
                              u,
                              e.target.value as UserRole,
                              u.canViewProfit,
                              u.isActive
                            )
                          }
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-medium disabled:opacity-50"
                        >
                          {(['admin', 'staff', 'customer'] as const).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          disabled={isSelf || u.role === 'admin' || u.role === 'customer'}
                          checked={u.role === 'admin' ? true : u.canViewProfit}
                          onChange={(e) =>
                            void handlePermissionChange(u, u.role, e.target.checked, u.isActive)
                          }
                          className="rounded accent-emerald-600 disabled:opacity-50"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            void handlePermissionChange(u, u.role, u.canViewProfit, !u.isActive)
                          }
                          className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                            u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {u.isActive ? 'פעיל' : 'מושבת'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

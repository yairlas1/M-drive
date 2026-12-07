import React, { useEffect, useState } from 'react';
import { Plus, Search, UserPlus, Trash2 } from 'lucide-react';
import { fetchAllCustomers, createCustomer, updateCustomer, deleteCustomer } from '../../services/firestoreService';
import { useAuth } from '../../contexts/AuthContext';
import { ConfirmDeleteDialog } from '../../components/admin/ConfirmDeleteDialog';
import type { Customer } from '../../types/mdrive';

export function AdminCustomersPage() {
  const { isAdmin } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchAllCustomers(100);
      setCustomers(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createCustomer({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim() || undefined,
        notes: notes.trim() || undefined,
        source: 'הזנה ידנית',
      });
      setFullName('');
      setPhone('');
      setEmail('');
      setCity('');
      setNotes('');
      setShowAdd(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotes = async (cust: Customer, newNotes: string) => {
    await updateCustomer(cust, { notes: newNotes });
    setCustomers((prev) => prev.map((c) => (c.id === cust.id ? { ...c, notes: newNotes } : c)));
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteCustomer(deleteTarget.id);
      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'שגיאה במחיקת הלקוח.');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.fullName} ${c.phone} ${c.email || ''} ${c.city || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לקוח לפי שם, טלפון או עיר..."
            className="w-full pr-9 pl-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          לקוח חדש
        </button>
      </div>

      {showAdd && (
        <form onSubmit={(e) => void handleCreate(e)} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">פתיחת כרטיס לקוח חדש</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="שם מלא *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
            <input
              type="tel"
              required
              placeholder="טלפון *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
            <input
              type="email"
              dir="ltr"
              placeholder="אימייל"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
            <input
              type="text"
              placeholder="עיר"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="הערות לתיק לקוח..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              שמור לקוח
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">טוען לקוחות...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">אין לקוחות רשומים עדיין.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold">
                <tr>
                  <th className="px-4 py-3">שם מלא</th>
                  <th className="px-4 py-3">טלפון</th>
                  <th className="px-4 py-3">אימייל</th>
                  <th className="px-4 py-3">עיר</th>
                  <th className="px-4 py-3">הערות תיק</th>
                  {isAdmin && <th className="px-4 py-3 text-left">מחיקה</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.fullName}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{c.phone}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{c.email || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{c.city || '—'}</td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        defaultValue={c.notes || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (c.notes || '')) {
                            void handleSaveNotes(c, e.target.value);
                          }
                        }}
                        placeholder="הוסף הערה..."
                        className="w-full px-2.5 py-1 rounded border border-transparent hover:border-slate-200 focus:border-emerald-500 focus:outline-none text-xs text-slate-700 bg-transparent"
                      />
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-left">
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(c);
                          }}
                          title="מחק לקוח"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        title="מחיקת כרטיס לקוח"
        description={
          deleteTarget
            ? `האם למחוק לצמיתות את כרטיס הלקוח של ${deleteTarget.fullName} (${deleteTarget.phone})?`
            : ''
        }
        busy={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}

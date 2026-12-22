import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ConfirmDialog } from './ConfirmDialog';
import { Toast } from './Toast';

interface TeacherRow {
  id: number;
  name: string;
  login_id: string;
  must_change_password: boolean;
  created_at: string;
  _count?: { quizzes: number };
}

export function AdminDashboard() {
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [tempCred, setTempCred] = useState<{ login_id: string; temp_password: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeacherRow | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadTeachers() {
    setLoading(true);
    try {
      const res = await api<{ teachers: TeacherRow[]; total: number }>(
        '/api/admin/teachers?page=1&limit=50'
      );
      setTeachers(res.teachers);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeachers();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ teacher: TeacherRow; temp_password: string }>('/api/admin/teachers', {
        method: 'POST',
        body: JSON.stringify({ name, login_id: loginId }),
      });
      setTempCred({ login_id: res.teacher.login_id, temp_password: res.temp_password });
      setName('');
      setLoginId('');
      setToast({ type: 'success', text: `Created teacher ${res.teacher.login_id}` });
      await loadTeachers();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleResetPassword(teacher: TeacherRow) {
    try {
      const res = await api<{ teacher: TeacherRow; temp_password?: string }>(
        `/api/admin/teachers/${teacher.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ reset_password: true }),
        }
      );
      if (res.temp_password) {
        setTempCred({ login_id: teacher.login_id, temp_password: res.temp_password });
      }
      setToast({ type: 'success', text: `Reset password for ${teacher.login_id}` });
      await loadTeachers();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await api(`/api/admin/teachers/${deleteTarget.id}`, { method: 'DELETE' });
      setToast({ type: 'success', text: `Deleted ${deleteTarget.login_id}` });
      setDeleteTarget(null);
      await loadTeachers();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  const activeCount = teachers.filter((t) => !t.must_change_password).length;
  const pendingCount = teachers.filter((t) => t.must_change_password).length;
  const filtered = teachers.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.login_id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
          <p className="text-sm text-slate-600">
            Provision teacher accounts, reset temporary passwords, and monitor quiz ownership.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
            <div className="text-xs text-slate-500">Total Teachers</div>
            <div className="text-xl font-bold text-indigo-950">{total}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5">
            <div className="text-xs text-emerald-700">Active</div>
            <div className="text-xl font-bold text-emerald-900">{activeCount}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5">
            <div className="text-xs text-amber-700">Pending Reset</div>
            <div className="text-xl font-bold text-amber-900">{pendingCount}</div>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Create Teacher Account</h2>
            <p className="mt-1 text-xs text-slate-500">
              Generates an 8-character temporary password required to be changed on first login.
            </p>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Full Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Dr. Ada Lovelace"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Login ID or Email
                </label>
                <input
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="e.g. ada@school.edu"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Create Teacher
              </button>
            </form>

            {tempCred && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                <div className="font-semibold">Temporary Credentials (shown once)</div>
                <div className="mt-1.5 space-y-1">
                  <div>
                    ID: <code className="rounded bg-white px-1.5 py-0.5">{tempCred.login_id}</code>
                  </div>
                  <div>
                    Password:{' '}
                    <code className="rounded bg-white px-1.5 py-0.5">{tempCred.temp_password}</code>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Teacher Directory</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or login ID..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:w-64"
            />
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading teachers...</p>
          ) : filtered.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No matching teacher accounts found.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Login ID</th>
                    <th className="py-2.5 pr-4">Quizzes</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-medium text-slate-900">{t.name}</td>
                      <td className="py-3 pr-4 text-slate-600">{t.login_id}</td>
                      <td className="py-3 pr-4">{t._count?.quizzes ?? 0}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            t.must_change_password
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {t.must_change_password ? 'Temp Password' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          onClick={() => handleResetPassword(t)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Reset PW
                        </button>
                        <button
                          onClick={() => setDeleteTarget(t)}
                          className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Teacher Account"
        message={`Delete teacher "${deleteTarget?.name}" (${deleteTarget?.login_id}) and all their quizzes?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

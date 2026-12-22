import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Toast } from './Toast';

interface StudentRow {
  id: number;
  name: string;
  login_id: string;
  must_change_password: boolean;
  created_at: string;
}

export function TeacherStudentsPanel() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    validRows: Array<{ name: string; login_id: string }>;
    errors: Array<{ row: number; error: string }>;
  } | null>(null);
  const [createdCreds, setCreatedCreds] = useState<
    Array<{ name: string; login_id: string; temp_password: string }>
  >([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadStudents() {
    try {
      const res = await api<{ students: StudentRow[]; total: number }>('/api/students?page=1&limit=50');
      setStudents(res.students);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadStudents();
  }, []);

  async function handlePreview() {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await api<any>('/api/students/import', { method: 'POST', body: form });
      setPreview({ validRows: res.validRows, errors: res.errors });
      setCreatedCreds([]);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleConfirm() {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await api<{ created: any[] }>('/api/students/import?confirm=true', {
        method: 'POST',
        body: form,
      });
      setCreatedCreds(res.created);
      setPreview(null);
      setFile(null);
      setToast({ type: 'success', text: `Imported ${res.created.length} students` });
      await loadStudents();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  function downloadCredentialsCsv() {
    const header = 'name,login_id,temp_password';
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = createdCreds.map((c) => [esc(c.name), esc(c.login_id), esc(c.temp_password)].join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'student_credentials.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-slate-900">Import Student Class List</h3>
          <a
            href="/api/students/template"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            Download CSV Template
          </a>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPreview(null);
            }}
            className="text-sm"
          />
          <button
            type="button"
            disabled={!file}
            onClick={handlePreview}
            className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Preview Import
          </button>
          {preview && preview.errors.length === 0 && preview.validRows.length > 0 && (
            <button
              type="button"
              onClick={handleConfirm}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Confirm Import ({preview.validRows.length})
            </button>
          )}
        </div>

        {preview && (
          <div className="mt-4 space-y-3">
            <p className="text-sm font-medium text-slate-700">
              Valid rows: {preview.validRows.length} | Errors: {preview.errors.length}
            </p>
            {preview.errors.length > 0 && (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {preview.errors.map((err, i) => (
                  <div key={i}>
                    Row {err.row}: {err.error}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {createdCreds.length > 0 && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center justify-between">
              <strong className="text-sm text-emerald-900">
                Generated Student Credentials (save now):
              </strong>
              <button
                type="button"
                onClick={downloadCredentialsCsv}
                className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Download Credentials CSV
              </button>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-200">
                    <th className="py-1">Name</th>
                    <th className="py-1">Login ID</th>
                    <th className="py-1">Temp Password</th>
                  </tr>
                </thead>
                <tbody>
                  {createdCreds.map((c) => (
                    <tr key={c.login_id}>
                      <td className="py-1">{c.name}</td>
                      <td className="py-1">{c.login_id}</td>
                      <td className="py-1 font-mono">{c.temp_password}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900">Enrolled Students ({total})</h3>
        {students.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No students imported yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Login ID</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-4 font-medium">{s.name}</td>
                    <td className="py-2 pr-4 text-slate-600">{s.login_id}</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          s.must_change_password
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {s.must_change_password ? 'Pending First Login' : 'Active'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

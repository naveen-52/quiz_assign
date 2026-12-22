import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminDashboard } from './components/AdminDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { api } from './lib/api';
import type { Role, User } from './types';

function RoleHome({ role }: { role: Role }) {
  if (role === 'ADMIN') return <Navigate to="/admin" replace />;
  if (role === 'TEACHER') return <Navigate to="/teacher" replace />;
  return <Navigate to="/student" replace />;
}

function ProtectedRoute({
  user,
  allowedRoles,
  children,
}: {
  user: User | null;
  allowedRoles: Role[];
  children: React.ReactNode;
}) {
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/change-password" replace />;
  if (!allowedRoles.includes(user.role)) return <RoleHome role={user.role} />;
  return <>{children}</>;
}

const ROLE_META: Record<
  Role,
  { label: string; badge: string; hint: string; accent: string; placeholder: string }
> = {
  STUDENT: {
    label: 'Student',
    badge: 'bg-emerald-100 text-emerald-800',
    hint: 'Sign in with your assigned Student ID to join a quiz room, autosave answers, and view released scores.',
    accent: 'bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500',
    placeholder: 'e.g. stu001 or student@school.edu',
  },
  TEACHER: {
    label: 'Teacher',
    badge: 'bg-indigo-100 text-indigo-800',
    hint: 'Sign in with your Teacher ID or email to import students, author MCQs, publish rooms, and monitor live attendance.',
    accent: 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500',
    placeholder: 'e.g. prof_ada or teacher@school.edu',
  },
  ADMIN: {
    label: 'Admin',
    badge: 'bg-amber-100 text-amber-800',
    hint: 'System Administrator portal for creating and managing teacher accounts.',
    accent: 'bg-slate-900 hover:bg-slate-800 focus:ring-slate-500',
    placeholder: 'e.g. admin1',
  },
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<Role>('STUDENT');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const syncSession = () => {
      api<{ user: User }>('/api/auth/me')
        .then((res) => setUser(res.user))
        .catch(() => setUser(null))
        .finally(() => setLoading(false));
    };
    syncSession();
    window.addEventListener('focus', syncSession);
    return () => window.removeEventListener('focus', syncSession);
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login_id: loginId, password }),
      });
      setUser(res.user);
      setPassword('');
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (selectedRole === 'ADMIN') return;
    setError('');
    try {
      const res = await api<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          role: selectedRole,
          name: fullName,
          login_id: loginId,
          password,
        }),
      });
      setUser(res.user);
      setFullName('');
      setPassword('');
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api<{ user: User }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleLogout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading QuizRoom...
      </div>
    );
  }

  const meta = ROLE_META[selectedRole];

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-indigo-950/20 bg-indigo-950 text-white shadow-sm">
          <div className="flex w-full items-center justify-between px-4 py-3.5 sm:px-6 lg:px-10">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-bold text-indigo-950">
                Q
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight">QuizRoom</span>
                <span className="ml-2 hidden text-xs text-indigo-200 sm:inline">
                  Classroom MCQ Examination Platform
                </span>
              </div>
            </div>

            {user ? (
              <div className="flex items-center gap-3 text-sm">
                <span className="text-indigo-100">
                  {user.name}{' '}
                  <span className="ml-1 rounded-full bg-indigo-800 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    {user.role}
                  </span>
                </span>
                <button
                  onClick={handleLogout}
                  className="rounded-lg bg-indigo-800 px-3 py-1.5 font-medium text-white transition hover:bg-indigo-700"
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs">
                {(['STUDENT', 'TEACHER', 'ADMIN'] as Role[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setSelectedRole(r);
                      setError('');
                    }}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                      selectedRole === r
                        ? 'bg-emerald-500 text-indigo-950'
                        : 'text-indigo-200 hover:bg-indigo-900'
                    }`}
                  >
                    {ROLE_META[r].label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        <Routes>
          <Route
            path="/login"
            element={
              user ? (
                user.must_change_password ? (
                  <Navigate to="/change-password" replace />
                ) : (
                  <RoleHome role={user.role} />
                )
              ) : (
                <main className="w-full space-y-12 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
                  {/* Hero + Illustration + Auth Portal */}
                  <section className="grid items-center gap-10 lg:grid-cols-12">
                    <div className="space-y-6 lg:col-span-7">
                      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-semibold text-emerald-800">
                        Built for Real Classrooms · Server-Timed · Autosave
                      </span>
                      <h1 className="text-4xl font-extrabold tracking-tight text-indigo-950 sm:text-5xl">
                        Run Secure MCQ Exams Without the Stress.
                      </h1>
                      <p className="max-w-2xl text-base leading-relaxed text-slate-600">
                        QuizRoom lets teachers author or bulk-import MCQs, publish private 6-character
                        exam rooms, monitor live attendance every 5 seconds, and export formula-safe
                        CSV results—while students attend smoothly on any phone.
                      </p>

                      <div className="flex flex-wrap gap-3">
                        <a
                          href="#auth-portal"
                          onClick={() => setSelectedRole('STUDENT')}
                          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                        >
                          Join a Quiz Room
                        </a>
                        <a
                          href="#auth-portal"
                          onClick={() => setSelectedRole('TEACHER')}
                          className="rounded-xl border border-indigo-200 bg-white px-5 py-3 text-sm font-semibold text-indigo-900 shadow-sm transition hover:bg-indigo-50"
                        >
                          Teacher Portal
                        </a>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-indigo-950 shadow-xl">
                        <img
                          src="/hero-quizroom.svg"
                          alt="QuizRoom Teacher Dashboard and Student Mobile Exam Illustration"
                          className="h-auto w-full object-cover"
                        />
                      </div>
                    </div>

                    {/* Right: 2-Role Login & Sign Up Portal */}
                    <div id="auth-portal" className="lg:col-span-5">
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRole('STUDENT');
                              setError('');
                            }}
                            className={`rounded-lg py-2 text-sm font-semibold transition ${
                              selectedRole === 'STUDENT'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Student
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRole('TEACHER');
                              setError('');
                            }}
                            className={`rounded-lg py-2 text-sm font-semibold transition ${
                              selectedRole === 'TEACHER'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Teacher
                          </button>
                        </div>

                        <div className="mt-5 flex items-center justify-between">
                          <h2 className="text-xl font-bold text-slate-900">
                            {meta.label}{' '}
                            {selectedRole !== 'ADMIN' && authMode === 'signup' ? 'Sign Up' : 'Sign In'}
                          </h2>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badge}`}>
                            {selectedRole}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{meta.hint}</p>

                        {selectedRole !== 'ADMIN' && (
                          <div className="mt-4 flex gap-4 border-b border-slate-200 text-sm font-medium">
                            <button
                              type="button"
                              onClick={() => {
                                setAuthMode('login');
                                setError('');
                              }}
                              className={`border-b-2 pb-2 transition ${
                                authMode === 'login'
                                  ? 'border-indigo-600 text-indigo-700'
                                  : 'border-transparent text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Sign In
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAuthMode('signup');
                                setError('');
                              }}
                              className={`border-b-2 pb-2 transition ${
                                authMode === 'signup'
                                  ? 'border-indigo-600 text-indigo-700'
                                  : 'border-transparent text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Sign Up
                            </button>
                          </div>
                        )}

                        {error && (
                          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                            {error}
                          </div>
                        )}

                        <form
                          onSubmit={
                            selectedRole !== 'ADMIN' && authMode === 'signup'
                              ? handleRegister
                              : handleLogin
                          }
                          className="mt-5 space-y-4"
                        >
                          {selectedRole !== 'ADMIN' && authMode === 'signup' && (
                            <div>
                              <label className="block text-sm font-medium text-slate-700">
                                Full Name
                              </label>
                              <input
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Enter your full name"
                                required
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                              />
                            </div>
                          )}
                          <div>
                            <label className="block text-sm font-medium text-slate-700">
                              Login ID or Email
                            </label>
                            <input
                              value={loginId}
                              onChange={(e) => setLoginId(e.target.value)}
                              placeholder={meta.placeholder}
                              required
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700">
                              Password{' '}
                              {selectedRole !== 'ADMIN' && authMode === 'signup' ? '(min 6 chars)' : ''}
                            </label>
                            <input
                              type="password"
                              minLength={
                                selectedRole !== 'ADMIN' && authMode === 'signup' ? 6 : undefined
                              }
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              required
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition focus:ring-2 focus:ring-offset-1 ${meta.accent}`}
                          >
                            {selectedRole !== 'ADMIN' && authMode === 'signup'
                              ? `Create ${meta.label} Account`
                              : `Sign in as ${meta.label}`}
                          </button>
                        </form>

                        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRole(selectedRole === 'ADMIN' ? 'STUDENT' : 'ADMIN');
                              setAuthMode('login');
                              setError('');
                            }}
                            className="text-xs font-medium text-slate-500 hover:text-indigo-700 hover:underline"
                          >
                            {selectedRole === 'ADMIN'
                              ? '← Back to Student / Teacher Login'
                              : 'System Administrator? Sign in here'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Workflow Steps */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                    <div className="text-center">
                      <h2 className="text-2xl font-bold text-slate-900">How QuizRoom Works</h2>
                      <p className="mt-1 text-sm text-slate-600">
                        Four reliable steps from question authoring to graded CSV export.
                      </p>
                    </div>
                    <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        {
                          step: '01',
                          title: 'Author & Import',
                          desc: 'Add 2–6 option MCQs manually or bulk-import CSV/Excel with row-level preview.',
                        },
                        {
                          step: '02',
                          title: 'Publish Room',
                          desc: 'Generate a unique 6-character Room ID and hashed password with custom time windows.',
                        },
                        {
                          step: '03',
                          title: 'Timed Exam',
                          desc: 'Students join on mobile, answers autosave with retry, and refresh preserves progress.',
                        },
                        {
                          step: '04',
                          title: 'Monitor & Export',
                          desc: 'Watch live attendance every 5s, release scores when ready, and download safe CSVs.',
                        },
                      ].map((item) => (
                        <div key={item.step} className="rounded-xl border border-slate-100 bg-slate-50 p-5">
                          <span className="inline-block rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white">
                            {item.step}
                          </span>
                          <h3 className="mt-3 font-semibold text-slate-900">{item.title}</h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                </main>
              )
            }
          />

          <Route
            path="/change-password"
            element={
              !user ? (
                <Navigate to="/login" replace />
              ) : !user.must_change_password ? (
                <RoleHome role={user.role} />
              ) : (
                <div className="mx-auto mt-12 max-w-md px-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-md">
                    <h1 className="text-xl font-bold text-slate-900">Change Temporary Password</h1>
                    <p className="mt-1 text-sm text-slate-600">
                      You must set a new password before accessing your dashboard.
                    </p>
                    {error && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {error}
                      </div>
                    )}
                    <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700">
                          Current Password
                        </label>
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">
                          New Password (min 6 chars)
                        </label>
                        <input
                          type="password"
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                      >
                        Update Password
                      </button>
                    </form>
                  </div>
                </div>
              )
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute user={user} allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher"
            element={
              <ProtectedRoute user={user} allowedRoles={['TEACHER']}>
                <TeacherDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student"
            element={
              <ProtectedRoute user={user} allowedRoles={['STUDENT']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={user ? <RoleHome role={user.role} /> : <Navigate to="/login" replace />}
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

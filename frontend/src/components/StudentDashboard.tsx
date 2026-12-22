import React, { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { Question } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { Toast } from './Toast';

interface AttemptDetail {
  attempt: {
    id: number;
    quiz_id: number;
    title: string;
    description: string;
    started_at: string;
    expires_at: string;
    submitted_at: string | null;
    time_left_ms: number;
  };
  questions: Question[];
  answers: Record<number, number>;
}

export function StudentDashboard() {
  const [attempts, setAttempts] = useState<any[]>([]);
  const [roomCode, setRoomCode] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [joinError, setJoinError] = useState('');
  const [detail, setDetail] = useState<AttemptDetail | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [saveState, setSaveState] = useState<Record<number, 'saving' | 'saved' | 'error'>>({});
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [leaderboard, setLeaderboard] = useState<any>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const deadlineMsRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const latestSeqRef = useRef<Record<number, number>>({});
  const pendingSavesRef = useRef<Record<number, Promise<boolean>>>({});
  const failedQuestionsRef = useRef<Set<number>>(new Set());

  async function loadAttempts() {
    const res = await api<{ attempts: any[] }>('/api/attempts');
    setAttempts(res.attempts);
  }

  useEffect(() => {
    loadAttempts().catch((err: any) => setToast({ type: 'error', text: err.message }));
  }, []);

  async function loadResult(attemptId: number, quizId: number) {
    const res = await api<any>(`/api/attempts/${attemptId}/result`);
    setResult(res);
    if (res.visibility === 'PUBLIC' && res.score !== null) {
      api(`/api/quizzes/${quizId}/leaderboard`)
        .then(setLeaderboard)
        .catch(() => setLeaderboard(null));
    } else {
      setLeaderboard(null);
    }
  }

  async function openAttempt(attemptId: number) {
    setResult(null);
    setLeaderboard(null);
    try {
      const res = await api<AttemptDetail>(`/api/attempts/${attemptId}`);
      if (res.attempt.submitted_at) {
        setDetail(null);
        await loadResult(attemptId, res.attempt.quiz_id);
      } else {
        autoSubmittedRef.current = false;
        deadlineMsRef.current = Date.now() + res.attempt.time_left_ms;
        setDetail(res);
        setCurrentIdx(0);
        setAnswers(res.answers);
        setTimeLeftMs(res.attempt.time_left_ms);
      }
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    if (!detail || detail.attempt.submitted_at) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, deadlineMsRef.current - Date.now());
      setTimeLeftMs(remaining);
      if (remaining === 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        clearInterval(interval);
        executeSubmit(true);
      }
    }, 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && detail?.attempt.id) {
        api<AttemptDetail>(`/api/attempts/${detail.attempt.id}`)
          .then((res) => {
            if (res.attempt.submitted_at) {
              setDetail(null);
              loadResult(res.attempt.id, res.attempt.quiz_id);
            } else {
              deadlineMsRef.current = Date.now() + res.attempt.time_left_ms;
              setTimeLeftMs(res.attempt.time_left_ms);
            }
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.attempt.id]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setJoinError('');
    try {
      const res = await api<{ attempt_id: number }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ room_code: roomCode, room_password: roomPassword }),
      });
      setRoomCode('');
      setRoomPassword('');
      await loadAttempts();
      await openAttempt(res.attempt_id);
    } catch (err: any) {
      setJoinError(err.message);
      setToast({ type: 'error', text: err.message });
    }
  }

  function saveAnswerWithRetry(
    attemptId: number,
    questionId: number,
    optionId: number,
    seq: number,
    retry = 0
  ): Promise<boolean> {
    if (latestSeqRef.current[questionId] !== seq) return Promise.resolve(true);
    setSaveState((prev) => ({ ...prev, [questionId]: 'saving' }));
    failedQuestionsRef.current.delete(questionId);

    const promise = api(`/api/attempts/${attemptId}/answers/${questionId}`, {
      method: 'PUT',
      body: JSON.stringify({ option_id: optionId }),
    })
      .then(() => {
        if (latestSeqRef.current[questionId] === seq) {
          setSaveState((prev) => ({ ...prev, [questionId]: 'saved' }));
        }
        return true;
      })
      .catch(async () => {
        if (latestSeqRef.current[questionId] !== seq) return true;
        if (retry < 2) {
          await new Promise((r) => setTimeout(r, 1500));
          return saveAnswerWithRetry(attemptId, questionId, optionId, seq, retry + 1);
        }
        failedQuestionsRef.current.add(questionId);
        setSaveState((prev) => ({ ...prev, [questionId]: 'error' }));
        return false;
      });

    pendingSavesRef.current[questionId] = promise;
    return promise;
  }

  function handleSelectOption(questionId: number, optionId: number) {
    if (!detail) return;
    const seq = (latestSeqRef.current[questionId] || 0) + 1;
    latestSeqRef.current[questionId] = seq;
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    saveAnswerWithRetry(detail.attempt.id, questionId, optionId, seq);
  }

  async function executeSubmit(isAuto = false) {
    if (!detail || submitting) return;
    setConfirmSubmit(false);
    setSubmitting(true);
    try {
      const pending = Object.values(pendingSavesRef.current);
      if (pending.length > 0) await Promise.all(pending);

      if (!isAuto && failedQuestionsRef.current.size > 0) {
        setToast({
          type: 'error',
          text: 'Some answers failed to save. Please retry them before submitting.',
        });
        setSubmitting(false);
        return;
      }

      const res = await api<any>(`/api/attempts/${detail.attempt.id}/submit`, { method: 'POST' });
      setDetail(null);
      setResult(res);
      await loadAttempts();
      if (res.visibility === 'PUBLIC' && res.score !== null) {
        const lb = await api(`/api/quizzes/${res.quiz_id}/leaderboard`).catch(() => null);
        setLeaderboard(lb);
      }
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  function formatTime(ms: number) {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  const submittedCount = attempts.filter((a) => a.submitted_at).length;
  const activeCount = attempts.length - submittedCount;
  const currentQuestion = detail?.questions[currentIdx];

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      {!detail && !result && (
        <>
          <div className="overflow-hidden rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-950 via-emerald-900 to-indigo-950 p-6 text-white shadow-lg">
            <div className="grid items-center gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
                  Student Exam Portal · Autosave Enabled
                </span>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Ready for Your Examination
                </h1>
                <p className="text-sm leading-relaxed text-emerald-100">
                  Enter your teacher&apos;s 6-character Room ID and password below. Your answers
                  save automatically on every selection and survive page refreshes.
                </p>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                    <div className="text-xs text-emerald-200">Joined</div>
                    <div className="text-xl font-bold">{attempts.length}</div>
                  </div>
                  <div className="rounded-xl bg-amber-500/20 px-3.5 py-2.5">
                    <div className="text-xs text-amber-200">In Progress</div>
                    <div className="text-xl font-bold text-amber-300">{activeCount}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-500/20 px-3.5 py-2.5">
                    <div className="text-xs text-emerald-200">Submitted</div>
                    <div className="text-xl font-bold text-emerald-300">{submittedCount}</div>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-5">
                <img
                  src="/student-banner.svg"
                  alt="Student Mobile Exam and Autosave Illustration"
                  className="w-full rounded-xl border border-emerald-700/40 shadow-md"
                />
              </div>
            </div>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Enter Exam
              </span>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">Join Quiz Room</h2>
              <p className="mt-1 text-xs text-slate-500">
                Ask your teacher for the 6-character Room ID and Room Password.
              </p>
              {joinError && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {joinError}
                </div>
              )}
              <form onSubmit={handleJoin} className="mt-4 space-y-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Room ID</label>
                  <input
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="e.g. 24BDDC"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm uppercase focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Room Password</label>
                  <input
                    type="password"
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="6-character password"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Join Quiz
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
              <h2 className="text-lg font-semibold text-slate-900">Your Examinations</h2>
              {attempts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  You have not joined any quizzes yet. Enter a Room ID on the left to begin.
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-4">Quiz</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Score</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attempts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4 font-medium text-slate-900">{a.title}</td>
                          <td className="py-3 pr-4">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                a.submitted_at
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {a.submitted_at ? 'Submitted' : 'In Progress'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-medium">
                            {a.score !== null ? a.score : 'Hidden / Pending'}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => openAttempt(a.id)}
                              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                              {a.submitted_at ? 'View Result' : 'Resume Exam'}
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
        </>
      )}

      {detail && currentQuestion && (
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-md">
            <div>
              <h2 className="font-bold text-slate-900">{detail.attempt.title}</h2>
              <p className="text-xs text-slate-500">
                Question {currentIdx + 1} of {detail.questions.length} ·{' '}
                {Object.keys(answers).length} answered
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-indigo-100 px-3.5 py-1 font-mono text-sm font-bold text-indigo-900">
                {formatTime(timeLeftMs)}
              </span>
              <button
                disabled={submitting}
                onClick={() => setConfirmSubmit(true)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Exam'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-3">
            {detail.questions.map((q, idx) => {
              const answered = answers[q.id] !== undefined;
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-9 w-9 rounded-lg text-xs font-semibold transition ${
                    idx === currentIdx
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : answered
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Q{currentIdx + 1}. {currentQuestion.text}{' '}
                <span className="text-sm font-normal text-slate-500">
                  ({currentQuestion.marks} marks)
                </span>
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  saveState[currentQuestion.id] === 'saved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : saveState[currentQuestion.id] === 'error'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {saveState[currentQuestion.id] === 'saving'
                  ? 'Saving...'
                  : saveState[currentQuestion.id] === 'saved'
                    ? 'Saved'
                    : saveState[currentQuestion.id] === 'error'
                      ? 'Save failed — tap to retry'
                      : 'Autosave ready'}
              </span>
            </div>

            {currentQuestion.image_url && (
              <img
                src={currentQuestion.image_url}
                alt="Question"
                className="mt-3 max-h-64 rounded-lg border border-slate-200"
              />
            )}

            <div className="mt-4 space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const selected = answers[currentQuestion.id] === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${currentQuestion.id}`}
                      checked={selected}
                      onChange={() => handleSelectOption(currentQuestion.id, opt.id)}
                      className="mt-1"
                    />
                    <div className="flex-1 text-sm text-slate-800">
                      <div className="font-medium">{opt.text}</div>
                      {opt.image_url && (
                        <img src={opt.image_url} alt="Option" className="mt-2 max-h-40 rounded" />
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="mt-6 flex justify-between border-t border-slate-100 pt-4">
              <button
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                disabled={currentIdx === detail.questions.length - 1}
                onClick={() => setCurrentIdx((i) => Math.min(detail.questions.length - 1, i + 1))}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            Submitted
          </span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">{result.title || 'Examination Submitted'}</h2>
          {result.score === null ? (
            <p className="mt-2 text-sm text-slate-600">
              Your responses have been recorded. Scores are currently hidden or awaiting teacher release.
            </p>
          ) : (
            <div className="mt-4 rounded-xl bg-indigo-50 p-4">
              <div className="text-xs font-medium uppercase text-indigo-600">Your Score</div>
              <div className="mt-1 text-3xl font-bold text-indigo-950">
                {result.score} <span className="text-lg font-medium text-indigo-700">/ {result.total_marks}</span>
              </div>
            </div>
          )}

          {leaderboard && (
            <div className="mt-6">
              <h3 className="font-semibold text-slate-900">Class Leaderboard</h3>
              <table className="mt-2 w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Rank</th>
                    <th className="py-2 pr-4">Student</th>
                    <th className="py-2">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.leaderboard.map((row: any) => (
                    <tr key={row.rank}>
                      <td className="py-2 pr-4 font-semibold">#{row.rank}</td>
                      <td className="py-2 pr-4 font-medium">{row.student_name}</td>
                      <td className="py-2">{row.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button
            onClick={() => {
              setResult(null);
              setLeaderboard(null);
            }}
            className="mt-6 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ← Back to Student Portal
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmSubmit}
        title="Submit Examination"
        message="Are you sure you want to submit? You cannot change your answers afterwards."
        confirmLabel="Submit Now"
        onConfirm={() => executeSubmit(false)}
        onCancel={() => setConfirmSubmit(false)}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

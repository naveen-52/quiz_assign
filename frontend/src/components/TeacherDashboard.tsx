import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Quiz, QuizVisibility, ScoreVisibility } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { TeacherStudentsPanel } from './TeacherStudentsPanel';
import { Toast } from './Toast';

export function TeacherDashboard() {
  const [section, setSection] = useState<'quizzes' | 'students'>('quizzes');
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [quizSearch, setQuizSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED' | 'CLOSED'>('ALL');
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [tab, setTab] = useState<'editor' | 'status' | 'results'>('editor');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create quiz
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMin, setDurationMin] = useState(30);
  const [shuffle, setShuffle] = useState(false);
  const [visibility, setVisibility] = useState<QuizVisibility>('PRIVATE');
  const [scoreVisibility, setScoreVisibility] = useState<ScoreVisibility>('IMMEDIATE');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  // Edit draft quiz
  const [editingDraft, setEditingDraft] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDuration, setEditDuration] = useState(30);
  const [editShuffle, setEditShuffle] = useState(false);
  const [editStartsAt, setEditStartsAt] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [deleteQuizTarget, setDeleteQuizTarget] = useState<Quiz | null>(null);

  // MCQ Editor
  const [editingQId, setEditingQId] = useState<number | null>(null);
  const [qText, setQText] = useState('');
  const [qMarks, setQMarks] = useState(1);
  const [qImageUrl, setQImageUrl] = useState<string | null>(null);
  const [options, setOptions] = useState<Array<{ text: string; image_url: string | null }>>([
    { text: '', image_url: null },
    { text: '', image_url: null },
  ]);
  const [correctIdx, setCorrectIdx] = useState(0);

  // Bulk MCQ import
  const [mcqFile, setMcqFile] = useState<File | null>(null);
  const [mcqPreview, setMcqPreview] = useState<{ validRows: any[]; errors: any[] } | null>(null);

  // Publish credentials (shown once)
  const [roomCreds, setRoomCreds] = useState<{ room_code: string; room_password: string } | null>(
    null
  );

  // Live status & results
  const [liveStatus, setLiveStatus] = useState<any>(null);
  const [resultsData, setResultsData] = useState<any>(null);

  async function loadQuizzes() {
    try {
      const res = await api<{ quizzes: Quiz[] }>('/api/quizzes?page=1&limit=50');
      setQuizzes(res.quizzes);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function loadQuizDetail(id: number) {
    try {
      const res = await api<{ quiz: Quiz }>(`/api/quizzes/${id}`);
      setSelectedQuiz(res.quiz);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    loadQuizzes();
  }, []);

  useEffect(() => {
    if (!selectedQuiz?.id || tab !== 'status') return;
    let active = true;
    const poll = async () => {
      try {
        const res = await api(`/api/quizzes/${selectedQuiz.id}/status`);
        if (active) setLiveStatus(res);
      } catch (err: any) {
        if (active) setToast({ type: 'error', text: err.message });
      }
    };
    poll();
    const timer = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedQuiz?.id, tab]);

  useEffect(() => {
    if (!selectedQuiz?.id || tab !== 'results') return;
    api(`/api/quizzes/${selectedQuiz.id}/results`)
      .then(setResultsData)
      .catch((err: any) => setToast({ type: 'error', text: err.message }));
  }, [selectedQuiz?.id, tab]);

  async function handleCreateQuiz(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ quiz: Quiz }>('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          duration_min: Number(durationMin),
          shuffle,
          visibility,
          score_visibility: scoreVisibility,
          starts_at: startsAt ? new Date(startsAt).toISOString() : null,
          ends_at: endsAt ? new Date(endsAt).toISOString() : null,
        }),
      });
      setTitle('');
      setDescription('');
      setToast({ type: 'success', text: 'Draft quiz created' });
      await loadQuizzes();
      await loadQuizDetail(res.quiz.id);
      setTab('editor');
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleSaveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedQuiz) return;
    try {
      await api(`/api/quizzes/${selectedQuiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          duration_min: Number(editDuration),
          shuffle: editShuffle,
          starts_at: editStartsAt ? new Date(editStartsAt).toISOString() : null,
          ends_at: editEndsAt ? new Date(editEndsAt).toISOString() : null,
        }),
      });
      setEditingDraft(false);
      setToast({ type: 'success', text: 'Draft updated' });
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteQuiz() {
    if (!deleteQuizTarget) return;
    try {
      await api(`/api/quizzes/${deleteQuizTarget.id}`, { method: 'DELETE' });
      setToast({ type: 'success', text: 'Draft quiz deleted' });
      if (selectedQuiz?.id === deleteQuizTarget.id) setSelectedQuiz(null);
      setDeleteQuizTarget(null);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleUploadImage(file: File, optIdx?: number) {
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await api<{ image_url: string }>('/api/uploads', { method: 'POST', body: form });
      if (optIdx === undefined) {
        setQImageUrl(res.image_url);
      } else {
        setOptions((prev) =>
          prev.map((o, i) => (i === optIdx ? { ...o, image_url: res.image_url } : o))
        );
      }
      setToast({ type: 'success', text: 'Image uploaded' });
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  function resetQuestionForm() {
    setEditingQId(null);
    setQText('');
    setQMarks(1);
    setQImageUrl(null);
    setOptions([
      { text: '', image_url: null },
      { text: '', image_url: null },
    ]);
    setCorrectIdx(0);
  }

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedQuiz) return;
    const trimmed = options.map((o) => ({ text: o.text.trim(), image_url: o.image_url }));
    if (trimmed.length < 2 || trimmed.length > 6 || trimmed.some((o) => !o.text)) {
      setToast({ type: 'error', text: 'Provide 2 to 6 non-empty options' });
      return;
    }
    const payload = {
      text: qText,
      marks: Number(qMarks),
      image_url: qImageUrl,
      options: trimmed.map((o, idx) => ({ ...o, is_correct: idx === correctIdx })),
    };
    try {
      if (editingQId) {
        await api(`/api/questions/${editingQId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setToast({ type: 'success', text: 'Question updated' });
      } else {
        await api(`/api/quizzes/${selectedQuiz.id}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setToast({ type: 'success', text: 'Question added' });
      }
      resetQuestionForm();
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteQuestion(id: number) {
    if (!selectedQuiz) return;
    try {
      await api(`/api/questions/${id}`, { method: 'DELETE' });
      setToast({ type: 'success', text: 'Question deleted' });
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handlePreviewImport() {
    if (!selectedQuiz || !mcqFile) return;
    const form = new FormData();
    form.append('file', mcqFile);
    try {
      const res = await api<any>(`/api/quizzes/${selectedQuiz.id}/import`, {
        method: 'POST',
        body: form,
      });
      setMcqPreview(res);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleConfirmImport() {
    if (!selectedQuiz || !mcqFile) return;
    const form = new FormData();
    form.append('file', mcqFile);
    try {
      const res = await api<{ savedCount: number }>(
        `/api/quizzes/${selectedQuiz.id}/import?confirm=true`,
        { method: 'POST', body: form }
      );
      setToast({ type: 'success', text: `Imported ${res.savedCount} questions` });
      setMcqPreview(null);
      setMcqFile(null);
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handlePublish() {
    if (!selectedQuiz) return;
    try {
      const res = await api<{ room_code: string; room_password: string }>(
        `/api/quizzes/${selectedQuiz.id}/publish`,
        { method: 'POST' }
      );
      setRoomCreds(res);
      setToast({ type: 'success', text: 'Quiz published!' });
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleRegenerate() {
    if (!selectedQuiz) return;
    try {
      const res = await api<{ room_code: string; room_password: string }>(
        `/api/quizzes/${selectedQuiz.id}/regenerate-password`,
        { method: 'POST' }
      );
      setRoomCreds(res);
      setToast({ type: 'success', text: 'Room password regenerated' });
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleClose() {
    if (!selectedQuiz) return;
    try {
      await api(`/api/quizzes/${selectedQuiz.id}/close`, { method: 'POST' });
      setToast({ type: 'success', text: 'Quiz closed' });
      await loadQuizDetail(selectedQuiz.id);
      await loadQuizzes();
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  async function handleReleaseResults() {
    if (!selectedQuiz) return;
    try {
      await api(`/api/quizzes/${selectedQuiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ results_released: !selectedQuiz.results_released }),
      });
      setToast({
        type: 'success',
        text: selectedQuiz.results_released ? 'Results hidden' : 'Results released to students',
      });
      await loadQuizDetail(selectedQuiz.id);
    } catch (err: any) {
      setToast({ type: 'error', text: err.message });
    }
  }

  const canEditQuestions =
    selectedQuiz?.status === 'DRAFT' && (selectedQuiz._count?.attempts ?? 0) === 0;

  const publishedCount = quizzes.filter((q) => q.status === 'PUBLISHED').length;
  const totalQuestions = quizzes.reduce((s, q) => s + (q._count?.questions ?? 0), 0);
  const totalAttempts = quizzes.reduce((s, q) => s + (q._count?.attempts ?? 0), 0);
  const filteredQuizzes = quizzes.filter((q) => {
    const matchStatus = statusFilter === 'ALL' || q.status === statusFilter;
    const matchSearch =
      q.title.toLowerCase().includes(quizSearch.toLowerCase()) ||
      (q.room_code || '').toLowerCase().includes(quizSearch.toLowerCase());
    return matchStatus && matchSearch;
  });

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      {!selectedQuiz && (
        <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 p-6 text-white shadow-lg">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                Teacher Studio · Live Monitoring
              </span>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Teacher Workspace
              </h1>
              <p className="text-sm leading-relaxed text-indigo-100">
                Author 2–6 option MCQs, bulk-import CSV/Excel banks, publish password-protected
                rooms, and track live student attendance every 5 seconds.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
                <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xs text-indigo-200">Quizzes</div>
                  <div className="text-xl font-bold">{quizzes.length}</div>
                </div>
                <div className="rounded-xl bg-emerald-500/20 px-3.5 py-2.5">
                  <div className="text-xs text-emerald-200">Published</div>
                  <div className="text-xl font-bold text-emerald-300">{publishedCount}</div>
                </div>
                <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xs text-indigo-200">Questions</div>
                  <div className="text-xl font-bold">{totalQuestions}</div>
                </div>
                <div className="rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xs text-indigo-200">Attempts</div>
                  <div className="text-xl font-bold">{totalAttempts}</div>
                </div>
              </div>
            </div>
            <div className="lg:col-span-5">
              <img
                src="/teacher-banner.svg"
                alt="Teacher Quiz Authoring and Live Attendance Illustration"
                className="w-full rounded-xl border border-indigo-700/50 shadow-md"
              />
            </div>
          </div>
        </div>
      )}

      {!selectedQuiz && (
        <div className="flex gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setSection('quizzes')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              section === 'quizzes'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Quizzes &amp; Exams
          </button>
          <button
            onClick={() => setSection('students')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              section === 'students'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Student Class List
          </button>
        </div>
      )}

      {!selectedQuiz && section === 'students' && <TeacherStudentsPanel />}

      {!selectedQuiz && section === 'quizzes' && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">Your Quizzes</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Search title or room..."
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
            </div>
            {filteredQuizzes.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No matching quizzes found.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-4">Title</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Room ID</th>
                      <th className="py-2.5 pr-4">Questions</th>
                      <th className="py-2.5 pr-4">Attempts</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQuizzes.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-medium text-slate-900">{q.title}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              q.status === 'PUBLISHED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : q.status === 'CLOSED'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {q.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs">{q.room_code || '-'}</td>
                        <td className="py-3 pr-4">{q._count?.questions ?? 0}</td>
                        <td className="py-3 pr-4">{q._count?.attempts ?? 0}</td>
                        <td className="py-3 text-right space-x-2">
                          <button
                            onClick={() => {
                              setRoomCreds(null);
                              setEditingDraft(false);
                              resetQuestionForm();
                              setTab('editor');
                              loadQuizDetail(q.id);
                            }}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            Manage
                          </button>
                          {q.status === 'DRAFT' && (
                            <button
                              onClick={() => setDeleteQuizTarget(q)}
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Create Quiz</h2>
            <form onSubmit={handleCreateQuiz} className="mt-4 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Title</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Duration (minutes)</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    required
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Quiz Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as QuizVisibility)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="HIDDEN">Hidden</option>
                    <option value="PRIVATE">Private (own score)</option>
                    <option value="PUBLIC">Public (leaderboard)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Score Release</label>
                  <select
                    value={scoreVisibility}
                    onChange={(e) => setScoreVisibility(e.target.value as ScoreVisibility)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="IMMEDIATE">Immediate on submit</option>
                    <option value="AFTER_RELEASE">After teacher releases</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Starts At (optional)</label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Ends At (optional)</label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={shuffle}
                  onChange={(e) => setShuffle(e.target.checked)}
                />
                Shuffle questions and options per student
              </label>
              <button
                type="submit"
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Create Draft Quiz
              </button>
            </form>
          </div>
        </>
      )}

      {selectedQuiz && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => {
                setSelectedQuiz(null);
                setRoomCreds(null);
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              ← Back to Quizzes
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold">
                {selectedQuiz.status}
              </span>
              {selectedQuiz.room_code && (
                <span className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold">
                  Room: {selectedQuiz.room_code}
                </span>
              )}
              {selectedQuiz.status === 'DRAFT' && (
                <>
                  <button
                    onClick={() => {
                      setEditingDraft(true);
                      setEditTitle(selectedQuiz.title);
                      setEditDesc(selectedQuiz.description || '');
                      setEditDuration(selectedQuiz.duration_min);
                      setEditShuffle(selectedQuiz.shuffle);
                      setEditStartsAt(selectedQuiz.starts_at ? selectedQuiz.starts_at.slice(0, 16) : '');
                      setEditEndsAt(selectedQuiz.ends_at ? selectedQuiz.ends_at.slice(0, 16) : '');
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium"
                  >
                    Edit Settings
                  </button>
                  <button
                    onClick={handlePublish}
                    className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    Publish Quiz
                  </button>
                </>
              )}
              {selectedQuiz.status === 'PUBLISHED' && (
                <>
                  <button
                    onClick={handleRegenerate}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium"
                  >
                    Regenerate Password
                  </button>
                  <button
                    onClick={handleClose}
                    className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
                  >
                    Close Quiz
                  </button>
                </>
              )}
              <button
                onClick={handleReleaseResults}
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                {selectedQuiz.results_released ? 'Unrelease Scores' : 'Release Scores'}
              </button>
            </div>
          </div>

          {roomCreds && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <strong>Room Ready (password shown once):</strong> Room ID{' '}
              <code className="rounded bg-white px-1.5 py-0.5">{roomCreds.room_code}</code> | Password{' '}
              <code className="rounded bg-white px-1.5 py-0.5">{roomCreds.room_password}</code>
            </div>
          )}

          <div className="flex gap-2">
            {(['editor', 'status', 'results'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-4 py-2 text-sm font-medium capitalize ${
                  tab === t
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {t === 'editor'
                  ? `Questions (${selectedQuiz.questions?.length ?? 0})`
                  : t === 'status'
                    ? 'Live Attendance'
                    : 'Results & CSV'}
              </button>
            ))}
          </div>

          {tab === 'editor' && (
            <>
              {editingDraft && selectedQuiz.status === 'DRAFT' && (
                <form
                  onSubmit={handleSaveDraft}
                  className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <h3 className="font-semibold text-slate-900">Edit Draft Settings</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      required
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={editDuration}
                      onChange={(e) => setEditDuration(Number(e.target.value))}
                      required
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    <input
                      type="datetime-local"
                      value={editStartsAt}
                      onChange={(e) => setEditStartsAt(e.target.value)}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      type="datetime-local"
                      value={editEndsAt}
                      onChange={(e) => setEditEndsAt(e.target.value)}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editShuffle}
                      onChange={(e) => setEditShuffle(e.target.checked)}
                    />
                    Shuffle questions and options
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                    >
                      Save Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDraft(false)}
                      className="rounded-md border border-slate-300 px-4 py-2 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900">{selectedQuiz.title} — Questions</h3>
                <div className="mt-4 divide-y divide-slate-200">
                  {(selectedQuiz.questions || []).map((q, idx) => (
                    <div key={q.id} className="py-4">
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-sm text-slate-900">
                          Q{idx + 1}. {q.text} ({q.marks} marks)
                        </strong>
                        {canEditQuestions && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setEditingQId(q.id);
                                setQText(q.text);
                                setQMarks(q.marks);
                                setQImageUrl(q.image_url);
                                setOptions(q.options.map((o) => ({ text: o.text, image_url: o.image_url })));
                                setCorrectIdx(Math.max(0, q.options.findIndex((o) => o.is_correct)));
                              }}
                              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                      {q.image_url && (
                        <img src={q.image_url} alt="Question" className="mt-2 max-h-48 rounded-md" />
                      )}
                      <ul className="mt-2 space-y-1 text-sm">
                        {q.options.map((o) => (
                          <li
                            key={o.id}
                            className={o.is_correct ? 'font-semibold text-emerald-700' : 'text-slate-700'}
                          >
                            {o.text} {o.is_correct ? '(Correct)' : ''}
                            {o.image_url && (
                              <img src={o.image_url} alt="Option" className="mt-1 max-h-32 rounded" />
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {canEditQuestions && (
                <>
                  <form
                    onSubmit={handleSaveQuestion}
                    className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                  >
                    <h3 className="text-lg font-semibold text-slate-900">
                      {editingQId ? 'Edit Question' : 'Add Question'}
                    </h3>
                    <textarea
                      rows={2}
                      placeholder="Question prompt"
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      required
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600">Marks</label>
                        <input
                          type="number"
                          min={1}
                          value={qMarks}
                          onChange={(e) => setQMarks(Number(e.target.value))}
                          className="mt-1 w-24 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600">
                          Question Image (JPG/PNG/WebP ≤ 10MB)
                        </label>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadImage(f);
                          }}
                          className="mt-1 text-xs"
                        />
                      </div>
                    </div>
                    {qImageUrl && (
                      <div className="flex items-center gap-3">
                        <img src={qImageUrl} alt="Question preview" className="max-h-32 rounded" />
                        <button
                          type="button"
                          onClick={() => setQImageUrl(null)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                        >
                          Remove Image
                        </button>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-700">
                          Options (2–6, select one correct):
                        </span>
                        {options.length < 6 && (
                          <button
                            type="button"
                            onClick={() => setOptions([...options, { text: '', image_url: null }])}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium"
                          >
                            + Add Option
                          </button>
                        )}
                      </div>
                      {options.map((opt, idx) => (
                        <div key={idx} className="rounded-md border border-slate-200 p-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="radio"
                              name="correctOption"
                              checked={correctIdx === idx}
                              onChange={() => setCorrectIdx(idx)}
                            />
                            <input
                              value={opt.text}
                              onChange={(e) => {
                                const next = [...options];
                                next[idx] = { ...next[idx], text: e.target.value };
                                setOptions(next);
                              }}
                              placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                              required
                              className="min-w-[200px] flex-1 rounded border border-slate-300 px-2.5 py-1 text-sm"
                            />
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadImage(f, idx);
                              }}
                              className="text-xs"
                            />
                            {options.length > 2 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = options.filter((_, i) => i !== idx);
                                  setOptions(next);
                                  if (correctIdx === idx) setCorrectIdx(0);
                                  else if (correctIdx > idx) setCorrectIdx(correctIdx - 1);
                                }}
                                className="rounded border border-slate-300 px-2 py-1 text-xs"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          {opt.image_url && (
                            <img src={opt.image_url} alt="Option" className="mt-2 max-h-24 rounded" />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                      >
                        {editingQId ? 'Save Question' : 'Add Question'}
                      </button>
                      {editingQId && (
                        <button
                          type="button"
                          onClick={resetQuestionForm}
                          className="rounded-md border border-slate-300 px-4 py-2 text-sm"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">
                        Bulk Import MCQs (CSV / Excel)
                      </h3>
                      <a
                        href="/api/quizzes/import-template"
                        className="text-sm font-medium text-blue-600 hover:underline"
                      >
                        Download Question Template
                      </a>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={(e) => {
                          setMcqFile(e.target.files?.[0] || null);
                          setMcqPreview(null);
                        }}
                        className="text-sm"
                      />
                      <button
                        type="button"
                        disabled={!mcqFile}
                        onClick={handlePreviewImport}
                        className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                      >
                        Preview Import
                      </button>
                      {mcqPreview &&
                        mcqPreview.errors.length === 0 &&
                        mcqPreview.validRows.length > 0 && (
                          <button
                            type="button"
                            onClick={handleConfirmImport}
                            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                          >
                            Confirm Import ({mcqPreview.validRows.length})
                          </button>
                        )}
                    </div>
                    {mcqPreview && (
                      <div className="mt-4 space-y-2 text-sm">
                        <p className="font-medium">
                          Valid: {mcqPreview.validRows.length} | Errors: {mcqPreview.errors.length}
                        </p>
                        {mcqPreview.errors.length > 0 && (
                          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-red-700">
                            {mcqPreview.errors.map((err: any, i: number) => (
                              <div key={i}>
                                Row {err.row}: {err.error}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'status' && liveStatus && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">
                Live Attendance (polls every 5s)
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Enrolled</div>
                  <div className="text-xl font-bold">{liveStatus.total_enrolled}</div>
                </div>
                <div className="rounded-lg bg-blue-50 p-3">
                  <div className="text-xs text-blue-600">Joined</div>
                  <div className="text-xl font-bold text-blue-900">{liveStatus.joined}</div>
                </div>
                <div className="rounded-lg bg-amber-50 p-3">
                  <div className="text-xs text-amber-600">Attempting</div>
                  <div className="text-xl font-bold text-amber-900">{liveStatus.attempting}</div>
                </div>
                <div className="rounded-lg bg-emerald-50 p-3">
                  <div className="text-xs text-emerald-600">Submitted</div>
                  <div className="text-xl font-bold text-emerald-900">{liveStatus.submitted}</div>
                </div>
                <div className="rounded-lg bg-red-50 p-3">
                  <div className="text-xs text-red-600">Expired</div>
                  <div className="text-xl font-bold text-red-900">{liveStatus.expired}</div>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Student</th>
                      <th className="py-2 pr-4">Login ID</th>
                      <th className="py-2 pr-4">Answered</th>
                      <th className="py-2">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {liveStatus.attempts.map((a: any) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-4 font-medium">{a.student_name}</td>
                        <td className="py-2 pr-4 text-slate-600">{a.student_login_id}</td>
                        <td className="py-2 pr-4">
                          {a.answered_count} / {liveStatus.total_questions}
                        </td>
                        <td className="py-2">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium">
                            {a.state}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'results' && resultsData && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-900">
                  Results (Total Marks: {resultsData.total_marks})
                </h3>
                <a
                  href={`/api/quizzes/${selectedQuiz.id}/results?format=csv`}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Export CSV
                </a>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 pr-4">Student</th>
                      <th className="py-2 pr-4">Login ID</th>
                      <th className="py-2 pr-4">Score</th>
                      <th className="py-2">Submitted At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resultsData.results.map((r: any) => (
                      <tr key={r.attempt_id}>
                        <td className="py-2 pr-4 font-medium">{r.student_name}</td>
                        <td className="py-2 pr-4 text-slate-600">{r.student_login_id}</td>
                        <td className="py-2 pr-4">
                          {r.score !== null ? `${r.score} / ${r.total_marks}` : 'Not scored'}
                        </td>
                        <td className="py-2 text-slate-600">
                          {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : 'In progress'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!deleteQuizTarget}
        title="Delete Draft Quiz"
        message={`Delete draft quiz "${deleteQuizTarget?.title}"?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteQuiz}
        onCancel={() => setDeleteQuizTarget(null)}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

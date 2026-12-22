import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { verifyPassword } from '../utils/security';
import { canStudentViewScore, scoreAttemptInTx } from './scoring.service';

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function joinRoom(studentId: number, rawRoomCode: string, roomPassword: string) {
  const roomCode = rawRoomCode.toUpperCase();
  const quiz = await prisma.quiz.findUnique({ where: { room_code: roomCode } });
  if (!quiz || quiz.status !== 'PUBLISHED' || !quiz.room_password_hash) {
    throw new AppError(404, 'Quiz room not found or not open');
  }

  const ok = await verifyPassword(roomPassword, quiz.room_password_hash);
  if (!ok) {
    throw new AppError(403, 'Incorrect room password');
  }

  const existing = await prisma.attempt.findUnique({
    where: { quiz_id_student_id: { quiz_id: quiz.id, student_id: studentId } },
  });
  if (existing) {
    return { attempt_id: existing.id, resumed: true };
  }

  const now = new Date();
  if (quiz.starts_at && now < quiz.starts_at) {
    throw new AppError(403, 'Quiz has not started yet');
  }
  if (quiz.ends_at && now >= quiz.ends_at) {
    throw new AppError(403, 'Quiz window has ended');
  }

  const byDuration = new Date(now.getTime() + quiz.duration_min * 60 * 1000);
  const expiresAt = quiz.ends_at && quiz.ends_at < byDuration ? quiz.ends_at : byDuration;

  const attempt = await prisma.attempt.create({
    data: {
      quiz_id: quiz.id,
      student_id: studentId,
      started_at: now,
      expires_at: expiresAt,
    },
  });

  return { attempt_id: attempt.id, resumed: false };
}

export async function listStudentAttempts(studentId: number) {
  const attempts = await prisma.attempt.findMany({
    where: { student_id: studentId },
    orderBy: { started_at: 'desc' },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          status: true,
          visibility: true,
          score_visibility: true,
          results_released: true,
        },
      },
    },
  });

  return attempts.map((a) => ({
    id: a.id,
    quiz_id: a.quiz_id,
    title: a.quiz.title,
    quiz_status: a.quiz.status,
    visibility: a.quiz.visibility,
    score_visibility: a.quiz.score_visibility,
    results_released: a.quiz.results_released,
    started_at: a.started_at,
    expires_at: a.expires_at,
    submitted_at: a.submitted_at,
    score: canStudentViewScore(a.quiz) ? a.score : null,
  }));
}

export async function getAttemptDetail(attemptId: number, studentId: number) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          description: true,
          shuffle: true,
          status: true,
          questions: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              text: true,
              image_url: true,
              marks: true,
              position: true,
              options: {
                orderBy: { position: 'asc' },
                select: {
                  id: true,
                  text: true,
                  image_url: true,
                  position: true,
                  // Explicitly omit is_correct: never send correct answers to students during quiz
                },
              },
            },
          },
        },
      },
      answers: { select: { question_id: true, option_id: true } },
    },
  });

  if (!attempt) {
    throw new AppError(404, 'Attempt not found');
  }
  if (attempt.student_id !== studentId) {
    throw new AppError(403, 'Forbidden');
  }

  let questions = attempt.quiz.questions;
  if (attempt.quiz.shuffle) {
    questions = deterministicShuffle(questions, attempt.id).map((q) => ({
      ...q,
      options: deterministicShuffle(q.options, attempt.id + q.id),
    }));
  }

  const answers: Record<number, number> = {};
  for (const ans of attempt.answers) {
    answers[ans.question_id] = ans.option_id;
  }

  return {
    attempt: {
      id: attempt.id,
      quiz_id: attempt.quiz_id,
      title: attempt.quiz.title,
      description: attempt.quiz.description,
      quiz_status: attempt.quiz.status,
      started_at: attempt.started_at,
      expires_at: attempt.expires_at,
      submitted_at: attempt.submitted_at,
      time_left_ms: Math.max(0, attempt.expires_at.getTime() - Date.now()),
    },
    questions,
    answers,
  };
}

export async function saveAnswer(
  attemptId: number,
  studentId: number,
  questionId: number,
  optionId: number
) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { quiz: { select: { id: true, status: true } } },
  });
  if (!attempt) {
    throw new AppError(404, 'Attempt not found');
  }
  if (attempt.student_id !== studentId) {
    throw new AppError(403, 'Forbidden');
  }
  if (attempt.submitted_at !== null) {
    throw new AppError(409, 'Attempt already submitted');
  }
  if (attempt.quiz.status === 'CLOSED' || new Date() >= attempt.expires_at) {
    throw new AppError(409, 'Attempt has expired or quiz is closed');
  }

  const option = await prisma.option.findFirst({
    where: {
      id: optionId,
      question_id: questionId,
      question: { quiz_id: attempt.quiz_id },
    },
    select: { id: true },
  });
  if (!option) {
    throw new AppError(400, 'Option does not belong to this question/quiz');
  }

  const saved = await prisma.answer.upsert({
    where: { attempt_id_question_id: { attempt_id: attemptId, question_id: questionId } },
    update: { option_id: optionId },
    create: { attempt_id: attemptId, question_id: questionId, option_id: optionId },
  });

  return {
    ok: true,
    question_id: saved.question_id,
    option_id: saved.option_id,
    updated_at: saved.updated_at,
  };
}

export async function submitAttempt(attemptId: number, studentId: number) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          visibility: true,
          score_visibility: true,
          results_released: true,
          questions: { select: { marks: true } },
        },
      },
    },
  });
  if (!attempt) {
    throw new AppError(404, 'Attempt not found');
  }
  if (attempt.student_id !== studentId) {
    throw new AppError(403, 'Forbidden');
  }

  const scored = await scoreAttemptInTx(attemptId);
  if (!scored) {
    throw new AppError(404, 'Attempt not found');
  }

  const totalMarks = attempt.quiz.questions.reduce((sum, q) => sum + q.marks, 0);
  const showScore = canStudentViewScore(attempt.quiz);

  return {
    attempt_id: scored.id,
    quiz_id: attempt.quiz.id,
    title: attempt.quiz.title,
    submitted_at: scored.submitted_at,
    visibility: attempt.quiz.visibility,
    score_visibility: attempt.quiz.score_visibility,
    results_released: attempt.quiz.results_released,
    score: showScore ? scored.score : null,
    total_marks: showScore ? totalMarks : null,
  };
}

export async function getAttemptResult(attemptId: number, studentId: number) {
  let attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          visibility: true,
          score_visibility: true,
          results_released: true,
          questions: { select: { marks: true } },
        },
      },
    },
  });
  if (!attempt) {
    throw new AppError(404, 'Attempt not found');
  }
  if (attempt.student_id !== studentId) {
    throw new AppError(403, 'Forbidden');
  }

  if (attempt.submitted_at === null && new Date() >= attempt.expires_at) {
    const scored = await scoreAttemptInTx(attempt.id, attempt.expires_at);
    if (scored) {
      attempt = { ...attempt, submitted_at: scored.submitted_at, score: scored.score };
    }
  }

  if (attempt.submitted_at === null) {
    throw new AppError(409, 'Attempt has not been submitted yet');
  }

  const totalMarks = attempt.quiz.questions.reduce((sum, q) => sum + q.marks, 0);
  const showScore = canStudentViewScore(attempt.quiz);

  return {
    attempt_id: attempt.id,
    quiz_id: attempt.quiz.id,
    title: attempt.quiz.title,
    submitted_at: attempt.submitted_at,
    visibility: attempt.quiz.visibility,
    score_visibility: attempt.quiz.score_visibility,
    results_released: attempt.quiz.results_released,
    score: showScore ? attempt.score : null,
    total_marks: showScore ? totalMarks : null,
  };
}

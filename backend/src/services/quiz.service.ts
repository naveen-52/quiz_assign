import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { escapeCsvCell, generateRandomCode, hashPassword } from '../utils/security';
import {
  CreateQuizInput,
  QuestionInput,
  questionInputSchema,
  UpdateQuizInput,
} from '../validators/quiz.validator';
import { canStudentViewScore, scoreAttemptInTx } from './scoring.service';

export function sanitizeQuiz<T extends { room_password_hash?: string | null }>(quiz: T) {
  const { room_password_hash: _ignored, ...rest } = quiz;
  return rest;
}

export async function getOwnedQuizOrThrow(quizId: number, teacherId: number) {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId } });
  if (!quiz) {
    throw new AppError(404, 'Quiz not found');
  }
  if (quiz.teacher_id !== teacherId) {
    throw new AppError(403, 'Forbidden');
  }
  return quiz;
}

async function assertQuizEditable(quizId: number, teacherId: number) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);
  if (quiz.status !== 'DRAFT') {
    throw new AppError(409, 'Only draft quizzes can be modified');
  }
  const attemptsCount = await prisma.attempt.count({ where: { quiz_id: quizId } });
  if (attemptsCount > 0) {
    throw new AppError(409, 'Questions and settings are locked once attempts have started');
  }
  return quiz;
}

export async function listTeacherQuizzes(teacherId: number, page: number, limit: number) {
  const skip = (page - 1) * limit;
  const [quizzes, total] = await Promise.all([
    prisma.quiz.findMany({
      where: { teacher_id: teacherId },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      include: {
        _count: { select: { questions: true, attempts: true } },
      },
    }),
    prisma.quiz.count({ where: { teacher_id: teacherId } }),
  ]);

  return { quizzes: quizzes.map(sanitizeQuiz), total, page, limit };
}

export async function createQuiz(teacherId: number, input: CreateQuizInput) {
  if (input.starts_at && input.ends_at && new Date(input.starts_at) >= new Date(input.ends_at)) {
    throw new AppError(400, 'starts_at must be before ends_at');
  }

  const quiz = await prisma.quiz.create({
    data: {
      teacher_id: teacherId,
      title: input.title,
      description: input.description,
      duration_min: input.duration_min,
      starts_at: input.starts_at ? new Date(input.starts_at) : null,
      ends_at: input.ends_at ? new Date(input.ends_at) : null,
      shuffle: input.shuffle,
      visibility: input.visibility,
      score_visibility: input.score_visibility,
    },
  });

  return sanitizeQuiz(quiz);
}

export async function getQuizDetail(quizId: number, teacherId: number) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: {
      questions: {
        orderBy: { position: 'asc' },
        include: { options: { orderBy: { position: 'asc' } } },
      },
      _count: { select: { attempts: true } },
    },
  });
  if (!quiz) {
    throw new AppError(404, 'Quiz not found');
  }
  if (quiz.teacher_id !== teacherId) {
    throw new AppError(403, 'Forbidden');
  }
  return sanitizeQuiz(quiz);
}

export async function updateQuiz(quizId: number, teacherId: number, input: UpdateQuizInput) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);

  const draftOnlyKeys = (
    ['title', 'description', 'duration_min', 'starts_at', 'ends_at', 'shuffle'] as const
  ).filter((k) => input[k] !== undefined);

  if (draftOnlyKeys.length > 0 && quiz.status !== 'DRAFT') {
    throw new AppError(409, 'Only visibility and score release can be changed after publishing');
  }

  const nextStartsAt =
    input.starts_at !== undefined
      ? input.starts_at
        ? new Date(input.starts_at)
        : null
      : quiz.starts_at;
  const nextEndsAt =
    input.ends_at !== undefined
      ? input.ends_at
        ? new Date(input.ends_at)
        : null
      : quiz.ends_at;

  if (nextStartsAt && nextEndsAt && nextStartsAt >= nextEndsAt) {
    throw new AppError(400, 'starts_at must be before ends_at');
  }

  const updated = await prisma.quiz.update({
    where: { id: quizId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.duration_min !== undefined ? { duration_min: input.duration_min } : {}),
      ...(input.starts_at !== undefined ? { starts_at: nextStartsAt } : {}),
      ...(input.ends_at !== undefined ? { ends_at: nextEndsAt } : {}),
      ...(input.shuffle !== undefined ? { shuffle: input.shuffle } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...(input.score_visibility !== undefined ? { score_visibility: input.score_visibility } : {}),
      ...(input.results_released !== undefined ? { results_released: input.results_released } : {}),
    },
  });

  return sanitizeQuiz(updated);
}

export async function deleteQuiz(quizId: number, teacherId: number) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);
  if (quiz.status !== 'DRAFT') {
    throw new AppError(409, 'Only draft quizzes can be deleted');
  }
  await prisma.quiz.delete({ where: { id: quizId } });
}

export async function addQuestion(quizId: number, teacherId: number, input: QuestionInput) {
  await assertQuizEditable(quizId, teacherId);

  const last = await prisma.question.findFirst({
    where: { quiz_id: quizId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  const position = (last?.position ?? 0) + 1;

  return prisma.question.create({
    data: {
      quiz_id: quizId,
      text: input.text,
      image_url: input.image_url ?? null,
      marks: input.marks,
      position,
      options: {
        create: input.options.map((opt, idx) => ({
          text: opt.text,
          image_url: opt.image_url ?? null,
          is_correct: opt.is_correct,
          position: idx + 1,
        })),
      },
    },
    include: { options: { orderBy: { position: 'asc' } } },
  });
}

export async function updateQuestion(questionId: number, teacherId: number, input: QuestionInput) {
  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    include: { quiz: { select: { id: true, teacher_id: true, status: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'Question not found');
  }
  if (existing.quiz.teacher_id !== teacherId) {
    throw new AppError(403, 'Forbidden');
  }
  await assertQuizEditable(existing.quiz.id, teacherId);

  return prisma.$transaction(async (tx) => {
    await tx.option.deleteMany({ where: { question_id: questionId } });
    return tx.question.update({
      where: { id: questionId },
      data: {
        text: input.text,
        image_url: input.image_url ?? null,
        marks: input.marks,
        options: {
          create: input.options.map((opt, idx) => ({
            text: opt.text,
            image_url: opt.image_url ?? null,
            is_correct: opt.is_correct,
            position: idx + 1,
          })),
        },
      },
      include: { options: { orderBy: { position: 'asc' } } },
    });
  });
}

export async function deleteQuestion(questionId: number, teacherId: number) {
  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    include: { quiz: { select: { id: true, teacher_id: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'Question not found');
  }
  if (existing.quiz.teacher_id !== teacherId) {
    throw new AppError(403, 'Forbidden');
  }
  await assertQuizEditable(existing.quiz.id, teacherId);

  await prisma.question.delete({ where: { id: questionId } });
}

function normalizeImportedMcqRow(raw: Record<string, unknown>) {
  const getField = (...keys: string[]) => {
    for (const k of keys) {
      for (const actual of Object.keys(raw)) {
        if (actual.trim().toLowerCase() === k.toLowerCase()) {
          const val = String(raw[actual] ?? '').trim();
          if (val !== '') return val;
        }
      }
    }
    return '';
  };

  const text = getField('question', 'text', 'prompt');
  const marksRaw = getField('marks', 'points');
  const marks = marksRaw ? Number(marksRaw) : 1;
  const labels = ['a', 'b', 'c', 'd', 'e', 'f'];
  const optionTexts = labels
    .map((l) => ({ label: l.toUpperCase(), text: getField(`option_${l}`, `option ${l}`, l) }))
    .filter((o) => o.text.length > 0);

  const correctRaw = getField(
    'correct',
    'answer',
    'correct_option',
    'correct answer',
    'correct_answer'
  ).trim();
  const correctUpper = correctRaw.toUpperCase();
  let correctIndex = -1;
  const letterPrefix = correctUpper.match(/^([A-F])(?:\s*[).:\-]\s*.*)?$/);
  const numPrefix = correctUpper.match(/^([1-6])(?:\s*[).:\-]\s*.*)?$/);

  if (letterPrefix) {
    correctIndex = optionTexts.findIndex((o) => o.label === letterPrefix[1]);
  } else if (numPrefix) {
    const idx = Number(numPrefix[1]) - 1;
    if (idx >= 0 && idx < optionTexts.length) {
      correctIndex = idx;
    }
  } else if (correctRaw.length > 0) {
    correctIndex = optionTexts.findIndex(
      (o) => o.text.trim().toLowerCase() === correctRaw.toLowerCase()
    );
  }

  return {
    text,
    marks,
    options: optionTexts.map((o, idx) => ({
      text: o.text,
      is_correct: idx === correctIndex,
    })),
  };
}

export async function importQuestions(
  quizId: number,
  teacherId: number,
  rawRows: Array<Record<string, unknown>>,
  confirm: boolean
) {
  await assertQuizEditable(quizId, teacherId);

  const validRows: QuestionInput[] = [];
  const errors: Array<{ row: number; error: string }> = [];

  for (let i = 0; i < rawRows.length; i++) {
    const normalized = normalizeImportedMcqRow(rawRows[i]);
    const parsed = questionInputSchema.safeParse(normalized);
    if (!parsed.success) {
      errors.push({
        row: i + 1,
        error: parsed.error.issues.map((iss) => iss.message).join('; '),
      });
    } else {
      validRows.push(parsed.data);
    }
  }

  if (!confirm) {
    return { validRows, errors, savedCount: 0 };
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Fix invalid rows before confirming import', {
      validRows,
      errors,
      savedCount: 0,
    });
  }

  const last = await prisma.question.findFirst({
    where: { quiz_id: quizId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  let pos = (last?.position ?? 0) + 1;

  await prisma.$transaction(async (tx) => {
    for (const q of validRows) {
      await tx.question.create({
        data: {
          quiz_id: quizId,
          text: q.text,
          marks: q.marks,
          position: pos++,
          options: {
            create: q.options.map((o, idx) => ({
              text: o.text,
              is_correct: o.is_correct,
              position: idx + 1,
            })),
          },
        },
      });
    }
  });

  return { validRows, errors: [], savedCount: validRows.length };
}

export async function publishQuiz(quizId: number, teacherId: number) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { questions: { include: { options: true } } },
  });
  if (!quiz) throw new AppError(404, 'Quiz not found');
  if (quiz.teacher_id !== teacherId) throw new AppError(403, 'Forbidden');
  if (quiz.status !== 'DRAFT') throw new AppError(409, 'Only draft quizzes can be published');
  if (quiz.questions.length === 0) {
    throw new AppError(400, 'Add at least one question before publishing');
  }

  for (const q of quiz.questions) {
    if (q.options.length < 2 || q.options.length > 6) {
      throw new AppError(400, `Question "${q.text}" must have 2 to 6 options`);
    }
    if (q.options.filter((o) => o.is_correct).length !== 1) {
      throw new AppError(400, `Question "${q.text}" must have exactly one correct option`);
    }
  }

  let roomCode = quiz.room_code;
  if (!roomCode) {
    for (let i = 0; i < 10; i++) {
      const candidate = generateRandomCode(6);
      const exists = await prisma.quiz.findUnique({ where: { room_code: candidate } });
      if (!exists) {
        roomCode = candidate;
        break;
      }
    }
  }
  if (!roomCode) {
    throw new AppError(500, 'Could not generate unique room code');
  }

  const roomPassword = generateRandomCode(6);
  const roomPasswordHash = await hashPassword(roomPassword);

  const updated = await prisma.quiz.update({
    where: { id: quizId },
    data: {
      room_code: roomCode,
      room_password_hash: roomPasswordHash,
      status: 'PUBLISHED',
    },
  });

  return { quiz: sanitizeQuiz(updated), room_code: roomCode, room_password: roomPassword };
}

export async function regenerateRoomPassword(quizId: number, teacherId: number) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);
  if (quiz.status !== 'PUBLISHED') {
    throw new AppError(409, 'Quiz must be published to regenerate room password');
  }

  const roomPassword = generateRandomCode(6);
  const roomPasswordHash = await hashPassword(roomPassword);
  await prisma.quiz.update({
    where: { id: quizId },
    data: { room_password_hash: roomPasswordHash },
  });

  return { room_code: quiz.room_code, room_password: roomPassword };
}

export async function closeQuiz(quizId: number, teacherId: number) {
  await getOwnedQuizOrThrow(quizId, teacherId);

  const updated = await prisma.quiz.update({
    where: { id: quizId },
    data: { status: 'CLOSED' },
  });

  const openAttempts = await prisma.attempt.findMany({
    where: { quiz_id: quizId, submitted_at: null },
    select: { id: true },
  });
  for (const a of openAttempts) {
    await scoreAttemptInTx(a.id);
  }

  return sanitizeQuiz(updated);
}

export async function getLiveStatus(quizId: number, teacherId: number) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);
  const now = new Date();

  const [totalQuestions, totalEnrolled, attempts] = await Promise.all([
    prisma.question.count({ where: { quiz_id: quizId } }),
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.attempt.findMany({
      where: { quiz_id: quizId },
      orderBy: { started_at: 'desc' },
      include: {
        student: { select: { id: true, name: true, login_id: true } },
        _count: { select: { answers: true } },
      },
    }),
  ]);

  let attempting = 0;
  let submitted = 0;
  let expired = 0;

  const rows = attempts.map((a) => {
    let state: 'SUBMITTED' | 'ATTEMPTING' | 'EXPIRED';
    if (a.submitted_at !== null) {
      state = 'SUBMITTED';
      submitted++;
    } else if (a.expires_at <= now) {
      state = 'EXPIRED';
      expired++;
    } else {
      state = 'ATTEMPTING';
      attempting++;
    }

    return {
      id: a.id,
      student_id: a.student_id,
      student_name: a.student.name,
      student_login_id: a.student.login_id,
      state,
      started_at: a.started_at,
      expires_at: a.expires_at,
      submitted_at: a.submitted_at,
      answered_count: a._count.answers,
    };
  });

  return {
    quiz_id: quiz.id,
    status: quiz.status,
    room_code: quiz.room_code,
    total_questions: totalQuestions,
    total_enrolled: totalEnrolled,
    joined: attempts.length,
    not_joined: Math.max(0, totalEnrolled - attempts.length),
    attempting,
    submitted,
    expired,
    attempts: rows,
  };
}

export async function getQuizResults(quizId: number, teacherId: number) {
  const quiz = await getOwnedQuizOrThrow(quizId, teacherId);

  const [questions, attempts] = await Promise.all([
    prisma.question.findMany({ where: { quiz_id: quizId }, select: { marks: true } }),
    prisma.attempt.findMany({
      where: { quiz_id: quizId },
      orderBy: [{ score: 'desc' }, { submitted_at: 'asc' }],
      include: { student: { select: { name: true, login_id: true } } },
    }),
  ]);

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const results = attempts.map((a) => ({
    attempt_id: a.id,
    student_name: a.student.name,
    student_login_id: a.student.login_id,
    started_at: a.started_at,
    submitted_at: a.submitted_at,
    score: a.score,
    total_marks: totalMarks,
  }));

  return { quiz: sanitizeQuiz(quiz), total_marks: totalMarks, results };
}

export function formatResultsCsv(
  results: Array<{
    student_name: string;
    student_login_id: string;
    score: number | null;
    total_marks: number;
    started_at: Date;
    submitted_at: Date | null;
  }>
) {
  const header = 'student_name,login_id,score,total_marks,started_at,submitted_at';
  const rows = results.map((r) =>
    [
      escapeCsvCell(r.student_name),
      escapeCsvCell(r.student_login_id),
      escapeCsvCell(r.score ?? ''),
      escapeCsvCell(r.total_marks),
      escapeCsvCell(r.started_at.toISOString()),
      escapeCsvCell(r.submitted_at ? r.submitted_at.toISOString() : ''),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export async function getPublicLeaderboard(
  quizId: number,
  user: { id: number; role: 'ADMIN' | 'TEACHER' | 'STUDENT' }
) {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId } });
  if (!quiz) throw new AppError(404, 'Quiz not found');

  if (user.role === 'TEACHER') {
    if (quiz.teacher_id !== user.id) throw new AppError(403, 'Forbidden');
  } else if (user.role === 'STUDENT') {
    const attempt = await prisma.attempt.findUnique({
      where: { quiz_id_student_id: { quiz_id: quizId, student_id: user.id } },
      select: { id: true },
    });
    if (!attempt) throw new AppError(403, 'Forbidden');
  } else {
    throw new AppError(403, 'Forbidden');
  }

  if (quiz.visibility !== 'PUBLIC' || !canStudentViewScore(quiz)) {
    throw new AppError(403, 'Leaderboard is not currently available');
  }

  const [questions, attempts] = await Promise.all([
    prisma.question.findMany({ where: { quiz_id: quizId }, select: { marks: true } }),
    prisma.attempt.findMany({
      where: { quiz_id: quizId, submitted_at: { not: null } },
      orderBy: [{ score: 'desc' }, { submitted_at: 'asc' }],
      include: { student: { select: { name: true } } },
    }),
  ]);

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  return {
    quiz_id: quiz.id,
    title: quiz.title,
    total_marks: totalMarks,
    leaderboard: attempts.map((a, idx) => ({
      rank: idx + 1,
      student_name: a.student.name,
      score: a.score ?? 0,
      submitted_at: a.submitted_at,
    })),
  };
}

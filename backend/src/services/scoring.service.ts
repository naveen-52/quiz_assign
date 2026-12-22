import { QuizVisibility, ScoreVisibility } from '@prisma/client';
import { prisma } from '../config/prisma';

export function canStudentViewScore(quiz: {
  visibility: QuizVisibility;
  score_visibility: ScoreVisibility;
  results_released: boolean;
}): boolean {
  if (quiz.visibility === 'HIDDEN' || quiz.score_visibility === 'HIDDEN') {
    return false;
  }
  if (quiz.score_visibility === 'AFTER_RELEASE') {
    return quiz.results_released;
  }
  return true;
}

export async function scoreAttemptInTx(attemptId: number, submittedAt = new Date()) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.attempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: {
          include: {
            option: { select: { id: true, is_correct: true } },
            question: { select: { id: true, marks: true } },
          },
        },
      },
    });

    if (!attempt) return null;
    if (attempt.submitted_at !== null) {
      return attempt;
    }

    let score = 0;
    for (const ans of attempt.answers) {
      if (ans.option.is_correct) {
        score += ans.question.marks;
      }
    }

    return tx.attempt.update({
      where: { id: attemptId },
      data: {
        submitted_at: submittedAt,
        score,
      },
    });
  });
}

export async function scoreExpiredAttempts(): Promise<number> {
  const now = new Date();
  const expired = await prisma.attempt.findMany({
    where: {
      submitted_at: null,
      expires_at: { lte: now },
    },
    select: { id: true, expires_at: true },
  });

  let count = 0;
  for (const item of expired) {
    await scoreAttemptInTx(item.id, item.expires_at);
    count++;
  }
  return count;
}

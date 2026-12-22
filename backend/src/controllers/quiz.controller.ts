import { Request, Response } from 'express';
import * as quizService from '../services/quiz.service';
import { parseSpreadsheetRows } from '../services/student.service';
import { AppError, parsePositiveId } from '../utils/errors';
import { paginationQuerySchema } from '../validators/admin.validator';
import {
  createQuizSchema,
  questionInputSchema,
  updateQuizSchema,
} from '../validators/quiz.validator';

export async function listQuizzes(req: Request, res: Response) {
  const { page, limit } = paginationQuerySchema.parse(req.query);
  const result = await quizService.listTeacherQuizzes(req.user!.id, page, limit);
  res.json(result);
}

export async function createQuiz(req: Request, res: Response) {
  const parsed = createQuizSchema.parse(req.body);
  const quiz = await quizService.createQuiz(req.user!.id, parsed);
  res.status(201).json({ quiz });
}

export async function getQuiz(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const quiz = await quizService.getQuizDetail(quizId, req.user!.id);
  res.json({ quiz });
}

export async function updateQuiz(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const parsed = updateQuizSchema.parse(req.body);
  const quiz = await quizService.updateQuiz(quizId, req.user!.id, parsed);
  res.json({ quiz });
}

export async function deleteQuiz(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  await quizService.deleteQuiz(quizId, req.user!.id);
  res.json({ ok: true });
}

export async function addQuestion(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const parsed = questionInputSchema.parse(req.body);
  const question = await quizService.addQuestion(quizId, req.user!.id, parsed);
  res.status(201).json({ question });
}

export async function downloadMcqTemplate(_req: Request, res: Response) {
  const csv =
    'question,option_a,option_b,option_c,option_d,correct,marks\n' +
    'What is 2 + 2?,3,4,5,6,B,1\n' +
    'Capital of France?,Paris,Rome,Berlin,,A,2\n';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="questions_template.csv"');
  res.send(csv);
}

export async function importQuestions(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  let rawRows: Array<Record<string, unknown>> = [];

  if (req.file) {
    rawRows = parseSpreadsheetRows(req.file.buffer);
  } else if (Array.isArray(req.body?.rows)) {
    rawRows = req.body.rows;
  } else {
    throw new AppError(400, 'Provide a CSV/Excel file or rows array');
  }

  const confirm =
    req.query.confirm === 'true' || req.body?.confirm === true || req.body?.confirm === 'true';

  const result = await quizService.importQuestions(quizId, req.user!.id, rawRows, confirm);
  res.status(confirm ? 201 : 200).json(result);
}

export async function publishQuiz(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const result = await quizService.publishQuiz(quizId, req.user!.id);
  res.json(result);
}

export async function regeneratePassword(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const result = await quizService.regenerateRoomPassword(quizId, req.user!.id);
  res.json(result);
}

export async function closeQuiz(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const quiz = await quizService.closeQuiz(quizId, req.user!.id);
  res.json({ quiz });
}

export async function getLiveStatus(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const status = await quizService.getLiveStatus(quizId, req.user!.id);
  res.json(status);
}

export async function getResults(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const data = await quizService.getQuizResults(quizId, req.user!.id);

  if (req.query.format === 'csv') {
    const csv = quizService.formatResultsCsv(data.results);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="quiz-${quizId}-results.csv"`);
    res.send(csv);
    return;
  }

  res.json(data);
}

export async function getLeaderboard(req: Request, res: Response) {
  const quizId = parsePositiveId(req.params.id, 'quiz ID');
  const data = await quizService.getPublicLeaderboard(quizId, req.user!);
  res.json(data);
}

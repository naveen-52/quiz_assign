import { Request, Response } from 'express';
import * as quizService from '../services/quiz.service';
import { parsePositiveId } from '../utils/errors';
import { questionInputSchema } from '../validators/quiz.validator';

export async function updateQuestion(req: Request, res: Response) {
  const questionId = parsePositiveId(req.params.id, 'question ID');
  const parsed = questionInputSchema.parse(req.body);
  const question = await quizService.updateQuestion(questionId, req.user!.id, parsed);
  res.json({ question });
}

export async function deleteQuestion(req: Request, res: Response) {
  const questionId = parsePositiveId(req.params.id, 'question ID');
  await quizService.deleteQuestion(questionId, req.user!.id);
  res.json({ ok: true });
}

import { Request, Response } from 'express';
import * as examService from '../services/exam.service';
import { parsePositiveId } from '../utils/errors';
import { joinRoomSchema, saveAnswerSchema } from '../validators/exam.validator';

export async function joinRoom(req: Request, res: Response) {
  const parsed = joinRoomSchema.parse(req.body);
  const result = await examService.joinRoom(req.user!.id, parsed.room_code, parsed.room_password);
  res.status(result.resumed ? 200 : 201).json(result);
}

export async function listAttempts(req: Request, res: Response) {
  const attempts = await examService.listStudentAttempts(req.user!.id);
  res.json({ attempts });
}

export async function getAttempt(req: Request, res: Response) {
  const attemptId = parsePositiveId(req.params.id, 'attempt ID');
  const data = await examService.getAttemptDetail(attemptId, req.user!.id);
  res.json(data);
}

export async function saveAnswer(req: Request, res: Response) {
  const attemptId = parsePositiveId(req.params.id, 'attempt ID');
  const questionId = parsePositiveId(req.params.questionId, 'question ID');
  const parsed = saveAnswerSchema.parse(req.body);
  const result = await examService.saveAnswer(attemptId, req.user!.id, questionId, parsed.option_id);
  res.json(result);
}

export async function submitAttempt(req: Request, res: Response) {
  const attemptId = parsePositiveId(req.params.id, 'attempt ID');
  const result = await examService.submitAttempt(attemptId, req.user!.id);
  res.json(result);
}

export async function getAttemptResult(req: Request, res: Response) {
  const attemptId = parsePositiveId(req.params.id, 'attempt ID');
  const result = await examService.getAttemptResult(attemptId, req.user!.id);
  res.json(result);
}

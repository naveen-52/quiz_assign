import { Router } from 'express';
import * as examController from '../controllers/exam.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const attemptRouter = Router();

attemptRouter.use(requireAuth, requireRole('STUDENT'));

attemptRouter.get('/', asyncHandler(examController.listAttempts));
attemptRouter.get('/:id', asyncHandler(examController.getAttempt));
attemptRouter.put('/:id/answers/:questionId', requireCsrf, asyncHandler(examController.saveAnswer));
attemptRouter.post('/:id/submit', requireCsrf, asyncHandler(examController.submitAttempt));
attemptRouter.get('/:id/result', asyncHandler(examController.getAttemptResult));

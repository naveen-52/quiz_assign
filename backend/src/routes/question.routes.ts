import { Router } from 'express';
import * as questionController from '../controllers/question.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const questionRouter = Router();

questionRouter.use(requireAuth, requireRole('TEACHER'));

questionRouter.patch('/:id', requireCsrf, asyncHandler(questionController.updateQuestion));
questionRouter.delete('/:id', requireCsrf, asyncHandler(questionController.deleteQuestion));

import { Router } from 'express';
import multer from 'multer';
import * as quizController from '../controllers/quiz.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const quizRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const teacherOnly = requireRole('TEACHER');

quizRouter.get('/:id/leaderboard', requireAuth, asyncHandler(quizController.getLeaderboard));

quizRouter.use(requireAuth, teacherOnly);

quizRouter.get('/import-template', asyncHandler(quizController.downloadMcqTemplate));
quizRouter.get('/', asyncHandler(quizController.listQuizzes));
quizRouter.post('/', requireCsrf, asyncHandler(quizController.createQuiz));
quizRouter.get('/:id', asyncHandler(quizController.getQuiz));
quizRouter.patch('/:id', requireCsrf, asyncHandler(quizController.updateQuiz));
quizRouter.delete('/:id', requireCsrf, asyncHandler(quizController.deleteQuiz));
quizRouter.post('/:id/questions', requireCsrf, asyncHandler(quizController.addQuestion));
quizRouter.post(
  '/:id/import',
  requireCsrf,
  upload.single('file'),
  asyncHandler(quizController.importQuestions)
);
quizRouter.post('/:id/publish', requireCsrf, asyncHandler(quizController.publishQuiz));
quizRouter.post(
  '/:id/regenerate-password',
  requireCsrf,
  asyncHandler(quizController.regeneratePassword)
);
quizRouter.post('/:id/close', requireCsrf, asyncHandler(quizController.closeQuiz));
quizRouter.get('/:id/status', asyncHandler(quizController.getLiveStatus));
quizRouter.get('/:id/results', asyncHandler(quizController.getResults));

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import * as examController from '../controllers/exam.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const roomRouter = Router();

const joinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () =>
    env.isTest && process.env.TEST_JOIN_RATE_LIMIT
      ? Number(process.env.TEST_JOIN_RATE_LIMIT)
      : env.isTest
        ? 1000
        : 30,
  keyGenerator: (req) => `user:${req.user!.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many join attempts, please try again later.' },
});

roomRouter.post(
  '/join',
  requireAuth,
  requireRole('STUDENT'),
  requireCsrf,
  joinLimiter,
  asyncHandler(examController.joinRoom)
);

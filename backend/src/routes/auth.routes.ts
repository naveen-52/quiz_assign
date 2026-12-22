import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import * as authController from '../controllers/auth.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => (env.isTest ? 1000 : 20),
  keyGenerator: (req) => `${req.ip}:${String(req.body?.login_id ?? '').trim().toLowerCase()}`,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later.' },
});

authRouter.post('/login', loginLimiter, asyncHandler(authController.login));
authRouter.post('/register', loginLimiter, asyncHandler(authController.register));
authRouter.get('/me', requireAuth, asyncHandler(authController.me));
authRouter.post('/logout', requireAuth, requireCsrf, asyncHandler(authController.logout));
authRouter.post(
  '/change-password',
  requireAuth,
  requireCsrf,
  asyncHandler(authController.changePassword)
);

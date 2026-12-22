import { Router } from 'express';
import multer from 'multer';
import * as uploadController from '../controllers/upload.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

export const uploadRouter = Router();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'Only JPG, PNG, and WebP images up to 10 MB are allowed'));
    }
  },
});

uploadRouter.post(
  '/',
  requireAuth,
  requireRole('TEACHER'),
  requireCsrf,
  (req, _res, next) => {
    upload.single('image')(req, _res, (err: any) => {
      if (err) {
        next(err instanceof AppError ? err : new AppError(400, err.message || 'Invalid upload'));
        return;
      }
      next();
    });
  },
  asyncHandler(uploadController.uploadImage)
);

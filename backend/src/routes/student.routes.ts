import { Router } from 'express';
import multer from 'multer';
import * as studentController from '../controllers/student.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const studentRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

studentRouter.use(requireAuth, requireRole('TEACHER'));

studentRouter.get('/', asyncHandler(studentController.listStudents));
studentRouter.get('/template', asyncHandler(studentController.downloadTemplate));
studentRouter.post(
  '/import',
  requireCsrf,
  upload.single('file'),
  asyncHandler(studentController.importStudents)
);

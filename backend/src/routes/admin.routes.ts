import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/errors';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/teachers', asyncHandler(adminController.listTeachers));
adminRouter.post('/teachers', requireCsrf, asyncHandler(adminController.createTeacher));
adminRouter.patch('/teachers/:id', requireCsrf, asyncHandler(adminController.updateTeacher));
adminRouter.delete('/teachers/:id', requireCsrf, asyncHandler(adminController.deleteTeacher));

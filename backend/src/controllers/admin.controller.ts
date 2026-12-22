import { Request, Response } from 'express';
import * as adminService from '../services/admin.service';
import { parsePositiveId } from '../utils/errors';
import {
  createTeacherSchema,
  paginationQuerySchema,
  updateTeacherSchema,
} from '../validators/admin.validator';

export async function listTeachers(req: Request, res: Response) {
  const { page, limit } = paginationQuerySchema.parse(req.query);
  const result = await adminService.listTeachers(page, limit);
  res.json(result);
}

export async function createTeacher(req: Request, res: Response) {
  const parsed = createTeacherSchema.parse(req.body);
  const result = await adminService.createTeacher(parsed.name, parsed.login_id);
  res.status(201).json(result);
}

export async function updateTeacher(req: Request, res: Response) {
  const teacherId = parsePositiveId(req.params.id, 'teacher ID');
  const parsed = updateTeacherSchema.parse(req.body);
  const result = await adminService.updateTeacher(teacherId, parsed);
  res.json(result);
}

export async function deleteTeacher(req: Request, res: Response) {
  const teacherId = parsePositiveId(req.params.id, 'teacher ID');
  await adminService.deleteTeacher(teacherId);
  res.json({ ok: true });
}

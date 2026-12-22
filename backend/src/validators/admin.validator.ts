import { z } from 'zod';

export const createTeacherSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  login_id: z.string().trim().min(2, 'Login ID must be at least 2 characters').max(80),
});

export const updateTeacherSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  reset_password: z.boolean().optional(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

import { z } from 'zod';

export const loginSchema = z.object({
  login_id: z.string().trim().min(1, 'Login ID is required').max(100),
  password: z.string().min(1, 'Password is required').max(200),
});

export const registerSchema = z.object({
  role: z.enum(['STUDENT', 'TEACHER']),
  name: z.string().trim().min(1, 'Name is required').max(120),
  login_id: z.string().trim().min(2, 'Login ID or email must be at least 2 characters').max(100),
  password: z.string().min(6, 'Password must be at least 6 characters').max(200),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required').max(200),
  new_password: z.string().min(6, 'New password must be at least 6 characters').max(200),
});

import { z } from 'zod';

export const studentRowSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  login_id: z.string().trim().min(2, 'Login ID must be at least 2 characters').max(80),
});

export type StudentRowInput = z.infer<typeof studentRowSchema>;

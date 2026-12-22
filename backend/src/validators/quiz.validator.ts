import { z } from 'zod';

export const createQuizSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(1000).default(''),
  duration_min: z.coerce.number().int().min(1).max(300).default(30),
  starts_at: z.string().datetime().nullable().optional(),
  ends_at: z.string().datetime().nullable().optional(),
  shuffle: z.boolean().default(false),
  visibility: z.enum(['HIDDEN', 'PRIVATE', 'PUBLIC']).default('PRIVATE'),
  score_visibility: z.enum(['IMMEDIATE', 'AFTER_RELEASE', 'HIDDEN']).default('IMMEDIATE'),
});

export const updateQuizSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  duration_min: z.coerce.number().int().min(1).max(300).optional(),
  starts_at: z.string().datetime().nullable().optional(),
  ends_at: z.string().datetime().nullable().optional(),
  shuffle: z.boolean().optional(),
  visibility: z.enum(['HIDDEN', 'PRIVATE', 'PUBLIC']).optional(),
  score_visibility: z.enum(['IMMEDIATE', 'AFTER_RELEASE', 'HIDDEN']).optional(),
  results_released: z.boolean().optional(),
});

export const optionInputSchema = z.object({
  text: z.string().trim().min(1, 'Option text is required').max(500),
  image_url: z.string().trim().max(500).nullable().optional(),
  is_correct: z.boolean(),
});

export const questionInputSchema = z
  .object({
    text: z.string().trim().min(1, 'Question text is required').max(2000),
    image_url: z.string().trim().max(500).nullable().optional(),
    marks: z.coerce.number().int().min(1).max(100).default(1),
    options: z.array(optionInputSchema).min(2, 'At least 2 options required').max(6, 'At most 6 options allowed'),
  })
  .refine((q) => q.options.filter((o) => o.is_correct).length === 1, {
    message: 'Each question must have exactly one correct option',
    path: ['options'],
  });

export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type UpdateQuizInput = z.infer<typeof updateQuizSchema>;
export type QuestionInput = z.infer<typeof questionInputSchema>;

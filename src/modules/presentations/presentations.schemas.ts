import { z } from 'zod';

export const presentationIdParamSchema = z.object({
  presentationId: z.string().uuid('presentationId must be a valid UUID'),
});

export const listPresentationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createPresentationSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Presentation title is required')
    .max(200, 'Presentation title must not exceed 200 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must not exceed 2000 characters')
    .nullable()
    .optional(),
});

export const updatePresentationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Presentation title cannot be empty')
      .max(200, 'Presentation title must not exceed 200 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Description must not exceed 2000 characters')
      .nullable()
      .optional(),
  })
  .refine((data) => data.title !== undefined || data.description !== undefined, {
    message: 'At least one field (title or description) must be provided',
  });

export type ListPresentationsQuery = z.infer<typeof listPresentationsQuerySchema>;
export type CreatePresentationInput = z.infer<typeof createPresentationSchema>;
export type UpdatePresentationInput = z.infer<typeof updatePresentationSchema>;

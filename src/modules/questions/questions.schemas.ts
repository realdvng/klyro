import { z } from 'zod';

export const SUPPORTED_QUESTION_TYPES_PHASE_1 = ['multiple_choice'] as const;
export const ALL_QUESTION_TYPES = ['multiple_choice', 'word_cloud', 'rating', 'qa'] as const;

export const optionInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Option label is required')
    .max(200, 'Option label must not exceed 200 characters'),
  is_correct: z.boolean().optional().default(false),
});

export const createQuestionSchema = z.object({
  type: z.enum(ALL_QUESTION_TYPES).default('multiple_choice'),
  prompt: z
    .string()
    .trim()
    .min(1, 'Question prompt is required')
    .max(500, 'Question prompt must not exceed 500 characters'),
  settings: z.record(z.unknown()).optional().default({}),
  options: z
    .array(optionInputSchema)
    .min(2, 'Multiple choice questions require at least 2 options')
    .max(10, 'Multiple choice questions cannot exceed 10 options'),
});

export const updateQuestionSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(1, 'Question prompt cannot be empty')
      .max(500, 'Question prompt must not exceed 500 characters')
      .optional(),
    settings: z.record(z.unknown()).optional(),
  })
  .refine((data) => data.prompt !== undefined || data.settings !== undefined, {
    message: 'At least one field (prompt or settings) must be provided',
  });

export const reorderQuestionsSchema = z.object({
  question_ids: z
    .array(z.string().uuid('Each question_id must be a valid UUID'))
    .min(1, 'question_ids must contain at least one question ID'),
});

export const reorderOptionsSchema = z.object({
  option_ids: z
    .array(z.string().uuid('Each option_id must be a valid UUID'))
    .min(2, 'option_ids must contain at least two option IDs'),
});

export const createOptionSchema = optionInputSchema;

export const updateOptionSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, 'Option label cannot be empty')
      .max(200, 'Option label must not exceed 200 characters')
      .optional(),
    is_correct: z.boolean().optional(),
  })
  .refine((data) => data.label !== undefined || data.is_correct !== undefined, {
    message: 'At least one field (label or is_correct) must be provided',
  });

export const questionIdParamSchema = z.object({
  questionId: z.string().uuid('questionId must be a valid UUID'),
});

export const optionIdParamSchema = z.object({
  optionId: z.string().uuid('optionId must be a valid UUID'),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;
export type ReorderQuestionsInput = z.infer<typeof reorderQuestionsSchema>;
export type ReorderOptionsInput = z.infer<typeof reorderOptionsSchema>;
export type CreateOptionInput = z.infer<typeof createOptionSchema>;
export type UpdateOptionInput = z.infer<typeof updateOptionSchema>;

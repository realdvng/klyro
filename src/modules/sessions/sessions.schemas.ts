import { createHash, randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';

// Excludes 0, O, 1, I, L to avoid projector reading ambiguity
export const JOIN_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const JOIN_CODE_LENGTH = 6;

export function normalizeJoinCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function generateJoinCode(length = JOIN_CODE_LENGTH): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += JOIN_CODE_ALPHABET[randomInt(0, JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

export function generateParticipantToken(): string {
  return `ptok_${randomBytes(32).toString('hex')}`;
}

export function hashParticipantToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid('sessionId must be a valid UUID'),
});

export const sessionQuestionParamSchema = z.object({
  sessionId: z.string().uuid('sessionId must be a valid UUID'),
  questionId: z.string().uuid('questionId must be a valid UUID'),
});

export const launchSessionSchema = z
  .object({
    start_immediately: z.boolean().optional().default(false),
  })
  .optional()
  .default({ start_immediately: false });

export const joinSessionSchema = z.object({
  join_code: z
    .string()
    .transform((val) => normalizeJoinCode(val))
    .refine(
      (val) => /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6,8}$/.test(val),
      'Join code must be 6 unambiguous alphanumeric characters',
    ),
  nickname: z.string().trim().min(1).max(40).optional(),
});

export const updateParticipantSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(1, 'Name cannot be empty')
    .max(40, 'Name must be 40 characters or less'),
});

export const updateSessionSchema = z
  .object({
    active_question_id: z.string().uuid().optional(),
    voting_locked: z.boolean().optional(),
    results_visible: z.boolean().optional(),
    leaderboard_visible: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.active_question_id !== undefined ||
      data.voting_locked !== undefined ||
      data.results_visible !== undefined ||
      data.leaderboard_visible !== undefined,
    { message: 'At least one session control field must be provided' },
  );

export const resultsQuerySchema = z.object({
  question_id: z.string().uuid().optional(),
});

export const castVoteSchema = z.object({
  option_id: z.string().uuid('option_id must be a valid UUID'),
});

export type LaunchSessionInput = z.infer<typeof launchSessionSchema>;
export type JoinSessionInput = z.infer<typeof joinSessionSchema>;
export type UpdateParticipantInput = z.infer<typeof updateParticipantSchema>;
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;
export type CastVoteInput = z.infer<typeof castVoteSchema>;

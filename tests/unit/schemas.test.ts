import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../src/modules/auth/auth.schemas.js';
import {
  createPresentationSchema,
  updatePresentationSchema,
} from '../../src/modules/presentations/presentations.schemas.js';
import {
  createQuestionSchema,
  reorderQuestionsSchema,
  updateOptionSchema,
} from '../../src/modules/questions/questions.schemas.js';

describe('Zod validation schemas', () => {
  describe('auth schemas', () => {
    it('normalizes email to lowercase and trims display_name', () => {
      const parsed = registerSchema.parse({
        email: '  Alice@Example.COM  ',
        password: 'strong-password-123',
        display_name: '  Alice Presenter  ',
      });
      expect(parsed.email).toBe('alice@example.com');
      expect(parsed.display_name).toBe('Alice Presenter');
    });

    it('rejects passwords shorter than 8 characters', () => {
      const result = registerSchema.safeParse({
        email: 'alice@example.com',
        password: 'short',
        display_name: 'Alice',
      });
      expect(result.success).toBe(false);
    });

    it('rejects empty login password', () => {
      const result = loginSchema.safeParse({
        email: 'alice@example.com',
        password: '',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('presentation schemas', () => {
    it('rejects blank title on create', () => {
      const result = createPresentationSchema.safeParse({ title: '   ' });
      expect(result.success).toBe(false);
    });

    it('requires at least one field on update', () => {
      const result = updatePresentationSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe('question schemas', () => {
    it('accepts valid multiple_choice question with 2 options', () => {
      const parsed = createQuestionSchema.parse({
        prompt: 'Favorite runtime?',
        options: [{ label: 'Node.js' }, { label: 'Deno' }],
      });
      expect(parsed.type).toBe('multiple_choice');
      expect(parsed.options).toHaveLength(2);
      expect(parsed.options[0]?.is_correct).toBe(false);
    });

    it('rejects fewer than 2 options', () => {
      const result = createQuestionSchema.safeParse({
        prompt: 'Too few choices',
        options: [{ label: 'Only one' }],
      });
      expect(result.success).toBe(false);
    });

    it('rejects more than 10 options', () => {
      const options = Array.from({ length: 11 }, (_, i) => ({ label: `Option ${i + 1}` }));
      const result = createQuestionSchema.safeParse({
        prompt: 'Too many choices',
        options,
      });
      expect(result.success).toBe(false);
    });

    it('validates UUIDs in reorderQuestionsSchema', () => {
      const result = reorderQuestionsSchema.safeParse({ question_ids: ['not-a-uuid'] });
      expect(result.success).toBe(false);
    });

    it('requires at least one field in updateOptionSchema', () => {
      const result = updateOptionSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });
});

import type { Pool } from 'pg';
import { withTransaction } from '../../db/pool.js';
import {
  ForbiddenError,
  NotFoundError,
  UnprocessableEntityError,
} from '../../shared/errors.js';
import type { OptionDetail, QuestionDetail } from '../presentations/presentations.repository.js';
import { QuestionsRepository } from './questions.repository.js';
import {
  SUPPORTED_QUESTION_TYPES_PHASE_1,
  type CreateOptionInput,
  type CreateQuestionInput,
  type ReorderOptionsInput,
  type ReorderQuestionsInput,
  type UpdateOptionInput,
  type UpdateQuestionInput,
} from './questions.schemas.js';

const MIN_MCQ_OPTIONS = 2;
const MAX_MCQ_OPTIONS = 10;

export class QuestionsService {
  constructor(
    private readonly pool: Pool,
    private readonly repo: QuestionsRepository,
  ) {}

  async createQuestion(
    userId: string,
    presentationId: string,
    input: CreateQuestionInput,
  ): Promise<QuestionDetail> {
    if (!(SUPPORTED_QUESTION_TYPES_PHASE_1 as readonly string[]).includes(input.type)) {
      throw new UnprocessableEntityError(
        `Question type '${input.type}' is not yet supported in Phase 1. Only 'multiple_choice' is available.`,
      );
    }

    return withTransaction(this.pool, async (client) => {
      const presentation = await this.repo.findPresentationForUpdate(client, presentationId);
      if (!presentation) {
        throw new NotFoundError('Presentation not found.');
      }
      if (presentation.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to add questions to this presentation.');
      }

      const nextPos = await this.repo.getNextQuestionPosition(client, presentationId);
      const question = await this.repo.insertQuestion(client, {
        presentationId,
        type: input.type,
        prompt: input.prompt,
        position: nextPos,
        settings: input.settings ?? {},
      });

      const insertedOptions: OptionDetail[] = [];
      for (const [index, opt] of input.options.entries()) {
        const created = await this.repo.insertOption(client, {
          questionId: question.id,
          label: opt.label,
          position: index,
          isCorrect: opt.is_correct ?? false,
        });
        insertedOptions.push(created);
      }

      await this.repo.touchPresentation(client, presentationId);

      return {
        ...question,
        options: insertedOptions,
      };
    });
  }

  async updateQuestion(
    userId: string,
    questionId: string,
    input: UpdateQuestionInput,
  ): Promise<QuestionDetail> {
    return withTransaction(this.pool, async (client) => {
      const existing = await this.repo.findQuestionWithOwner(client, questionId, true);
      if (!existing) {
        throw new NotFoundError('Question not found.');
      }
      if (existing.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to modify this question.');
      }

      const updated = await this.repo.updateQuestion(client, questionId, input);
      const options = await this.repo.listOptionsByQuestion(client, questionId);
      await this.repo.touchPresentation(client, existing.presentation_id);

      return {
        ...updated,
        options,
      };
    });
  }

  async deleteQuestion(userId: string, questionId: string): Promise<void> {
    await withTransaction(this.pool, async (client) => {
      const existing = await this.repo.findQuestionWithOwner(client, questionId, true);
      if (!existing) {
        throw new NotFoundError('Question not found.');
      }
      if (existing.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to delete this question.');
      }

      await this.repo.deleteQuestionAndCompact(client, existing.presentation_id, questionId);
      await this.repo.touchPresentation(client, existing.presentation_id);
    });
  }

  async reorderQuestions(
    userId: string,
    presentationId: string,
    input: ReorderQuestionsInput,
  ): Promise<Omit<QuestionDetail, 'options'>[]> {
    const uniqueIds = new Set(input.question_ids);
    if (uniqueIds.size !== input.question_ids.length) {
      throw new UnprocessableEntityError('question_ids must not contain duplicates.');
    }

    return withTransaction(this.pool, async (client) => {
      const presentation = await this.repo.findPresentationForUpdate(client, presentationId);
      if (!presentation) {
        throw new NotFoundError('Presentation not found.');
      }
      if (presentation.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to reorder questions in this presentation.');
      }

      const existingIds = await this.repo.listQuestionIdsByPresentation(client, presentationId);
      if (
        existingIds.length !== input.question_ids.length ||
        existingIds.some((id) => !uniqueIds.has(id))
      ) {
        throw new UnprocessableEntityError(
          'question_ids must match the exact set of questions in the presentation.',
        );
      }

      // Uses DEFERRABLE INITIALLY DEFERRED unique constraint on (presentation_id, position)
      for (const [index, qId] of input.question_ids.entries()) {
        await this.repo.updateQuestionPosition(client, qId, index);
      }

      await this.repo.touchPresentation(client, presentationId);
      return this.repo.listQuestionsByPresentation(client, presentationId);
    });
  }

  async createOption(
    userId: string,
    questionId: string,
    input: CreateOptionInput,
  ): Promise<OptionDetail> {
    return withTransaction(this.pool, async (client) => {
      const question = await this.repo.findQuestionWithOwner(client, questionId, true);
      if (!question) {
        throw new NotFoundError('Question not found.');
      }
      if (question.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to modify this question.');
      }

      const currentOptions = await this.repo.listOptionsByQuestion(client, questionId);
      if (currentOptions.length >= MAX_MCQ_OPTIONS) {
        throw new UnprocessableEntityError(
          `Multiple choice questions cannot exceed ${MAX_MCQ_OPTIONS} options.`,
        );
      }

      const created = await this.repo.insertOption(client, {
        questionId,
        label: input.label,
        position: currentOptions.length,
        isCorrect: input.is_correct ?? false,
      });

      await this.repo.touchPresentation(client, question.presentation_id);
      return created;
    });
  }

  async updateOption(
    userId: string,
    optionId: string,
    input: UpdateOptionInput,
  ): Promise<OptionDetail> {
    return withTransaction(this.pool, async (client) => {
      const existing = await this.repo.findOptionWithOwner(client, optionId, true);
      if (!existing) {
        throw new NotFoundError('Option not found.');
      }
      if (existing.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to modify this option.');
      }

      const updated = await this.repo.updateOption(client, optionId, input);
      await this.repo.touchPresentation(client, existing.presentation_id);
      return updated;
    });
  }

  async deleteOption(userId: string, optionId: string): Promise<void> {
    await withTransaction(this.pool, async (client) => {
      const existing = await this.repo.findOptionWithOwner(client, optionId, true);
      if (!existing) {
        throw new NotFoundError('Option not found.');
      }
      if (existing.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to delete this option.');
      }

      const currentOptions = await this.repo.listOptionsByQuestion(client, existing.question_id);
      if (currentOptions.length <= MIN_MCQ_OPTIONS) {
        throw new UnprocessableEntityError(
          `Multiple choice questions require at least ${MIN_MCQ_OPTIONS} options.`,
        );
      }

      await this.repo.deleteOptionAndCompact(client, existing.question_id, optionId);
      await this.repo.touchPresentation(client, existing.presentation_id);
    });
  }

  async reorderOptions(
    userId: string,
    questionId: string,
    input: ReorderOptionsInput,
  ): Promise<OptionDetail[]> {
    const uniqueIds = new Set(input.option_ids);
    if (uniqueIds.size !== input.option_ids.length) {
      throw new UnprocessableEntityError('option_ids must not contain duplicates.');
    }

    return withTransaction(this.pool, async (client) => {
      const question = await this.repo.findQuestionWithOwner(client, questionId, true);
      if (!question) {
        throw new NotFoundError('Question not found.');
      }
      if (question.owner_id !== userId) {
        throw new ForbiddenError('You do not have permission to reorder options on this question.');
      }

      const existingOptions = await this.repo.listOptionsByQuestion(client, questionId);
      if (
        existingOptions.length !== input.option_ids.length ||
        existingOptions.some((o) => !uniqueIds.has(o.id))
      ) {
        throw new UnprocessableEntityError(
          'option_ids must match the exact set of options on this question.',
        );
      }

      for (const [index, optId] of input.option_ids.entries()) {
        await this.repo.updateOptionPosition(client, optId, index);
      }

      await this.repo.touchPresentation(client, question.presentation_id);
      return this.repo.listOptionsByQuestion(client, questionId);
    });
  }
}

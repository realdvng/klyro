import type { Queryable } from '../../db/pool.js';
import type { OptionDetail, QuestionDetail } from '../presentations/presentations.repository.js';

export interface PresentationOwnerRow {
  id: string;
  owner_id: string;
}

export interface QuestionWithOwnerRow {
  id: string;
  presentation_id: string;
  owner_id: string;
  type: string;
  prompt: string;
  position: number;
  settings: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface OptionWithOwnerRow {
  id: string;
  question_id: string;
  presentation_id: string;
  owner_id: string;
  label: string;
  position: number;
  is_correct: boolean;
  created_at: Date;
}

export class QuestionsRepository {
  async findPresentationForUpdate(
    db: Queryable,
    presentationId: string,
  ): Promise<PresentationOwnerRow | null> {
    const result = await db.query<PresentationOwnerRow>(
      `SELECT id, owner_id
       FROM presentations
       WHERE id = $1
       FOR UPDATE`,
      [presentationId],
    );
    return result.rows[0] ?? null;
  }

  async findQuestionWithOwner(
    db: Queryable,
    questionId: string,
    forUpdate = false,
  ): Promise<QuestionWithOwnerRow | null> {
    const lockClause = forUpdate ? 'FOR UPDATE OF q' : '';
    const result = await db.query<QuestionWithOwnerRow>(
      `SELECT
         q.id,
         q.presentation_id,
         p.owner_id,
         q.type,
         q.prompt,
         q.position,
         q.settings,
         q.created_at,
         q.updated_at
       FROM questions q
       JOIN presentations p ON p.id = q.presentation_id
       WHERE q.id = $1
       ${lockClause}`,
      [questionId],
    );
    return result.rows[0] ?? null;
  }

  async findOptionWithOwner(
    db: Queryable,
    optionId: string,
    forUpdate = false,
  ): Promise<OptionWithOwnerRow | null> {
    const lockClause = forUpdate ? 'FOR UPDATE OF o' : '';
    const result = await db.query<OptionWithOwnerRow>(
      `SELECT
         o.id,
         o.question_id,
         q.presentation_id,
         p.owner_id,
         o.label,
         o.position,
         o.is_correct,
         o.created_at
       FROM options o
       JOIN questions q ON q.id = o.question_id
       JOIN presentations p ON p.id = q.presentation_id
       WHERE o.id = $1
       ${lockClause}`,
      [optionId],
    );
    return result.rows[0] ?? null;
  }

  async getNextQuestionPosition(db: Queryable, presentationId: string): Promise<number> {
    const result = await db.query<{ next_pos: number }>(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next_pos
       FROM questions
       WHERE presentation_id = $1`,
      [presentationId],
    );
    return result.rows[0]?.next_pos ?? 0;
  }

  async insertQuestion(
    db: Queryable,
    input: {
      presentationId: string;
      type: string;
      prompt: string;
      position: number;
      settings: Record<string, unknown>;
    },
  ): Promise<Omit<QuestionDetail, 'options'>> {
    const result = await db.query<Omit<QuestionDetail, 'options'>>(
      `INSERT INTO questions (presentation_id, type, prompt, position, settings)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, presentation_id, type, prompt, position, settings, created_at, updated_at`,
      [input.presentationId, input.type, input.prompt, input.position, JSON.stringify(input.settings)],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to insert question');
    }
    return row;
  }

  async insertOption(
    db: Queryable,
    input: {
      questionId: string;
      label: string;
      position: number;
      isCorrect: boolean;
    },
  ): Promise<OptionDetail> {
    const result = await db.query<OptionDetail>(
      `INSERT INTO options (question_id, label, position, is_correct)
       VALUES ($1, $2, $3, $4)
       RETURNING id, question_id, label, position, is_correct, created_at`,
      [input.questionId, input.label, input.position, input.isCorrect],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to insert option');
    }
    return row;
  }

  async listOptionsByQuestion(db: Queryable, questionId: string): Promise<OptionDetail[]> {
    const result = await db.query<OptionDetail>(
      `SELECT id, question_id, label, position, is_correct, created_at
       FROM options
       WHERE question_id = $1
       ORDER BY position ASC`,
      [questionId],
    );
    return result.rows;
  }

  async listQuestionIdsByPresentation(db: Queryable, presentationId: string): Promise<string[]> {
    const result = await db.query<{ id: string }>(
      `SELECT id
       FROM questions
       WHERE presentation_id = $1
       ORDER BY position ASC`,
      [presentationId],
    );
    return result.rows.map((r) => r.id);
  }

  async updateQuestion(
    db: Queryable,
    questionId: string,
    patch: { prompt?: string; settings?: Record<string, unknown> },
  ): Promise<Omit<QuestionDetail, 'options'>> {
    const sets: string[] = ['updated_at = now()'];
    const values: unknown[] = [];

    if (patch.prompt !== undefined) {
      values.push(patch.prompt);
      sets.push(`prompt = $${values.length}`);
    }
    if (patch.settings !== undefined) {
      values.push(JSON.stringify(patch.settings));
      sets.push(`settings = $${values.length}::jsonb`);
    }

    values.push(questionId);
    const result = await db.query<Omit<QuestionDetail, 'options'>>(
      `UPDATE questions
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, presentation_id, type, prompt, position, settings, created_at, updated_at`,
      values,
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Question not found during update');
    }
    return row;
  }

  async updateQuestionPosition(
    db: Queryable,
    questionId: string,
    position: number,
  ): Promise<void> {
    await db.query(
      `UPDATE questions
       SET position = $2, updated_at = now()
       WHERE id = $1`,
      [questionId, position],
    );
  }

  async listQuestionsByPresentation(
    db: Queryable,
    presentationId: string,
  ): Promise<Omit<QuestionDetail, 'options'>[]> {
    const result = await db.query<Omit<QuestionDetail, 'options'>>(
      `SELECT id, presentation_id, type, prompt, position, settings, created_at, updated_at
       FROM questions
       WHERE presentation_id = $1
       ORDER BY position ASC`,
      [presentationId],
    );
    return result.rows;
  }

  async deleteQuestionAndCompact(
    db: Queryable,
    presentationId: string,
    questionId: string,
  ): Promise<void> {
    await db.query(`DELETE FROM questions WHERE id = $1`, [questionId]);
    await db.query(
      `WITH renumbered AS (
         SELECT id, ROW_NUMBER() OVER (ORDER BY position ASC) - 1 AS new_pos
         FROM questions
         WHERE presentation_id = $1
       )
       UPDATE questions q
       SET position = r.new_pos
       FROM renumbered r
       WHERE q.id = r.id`,
      [presentationId],
    );
  }

  async updateOption(
    db: Queryable,
    optionId: string,
    patch: { label?: string; is_correct?: boolean },
  ): Promise<OptionDetail> {
    const sets: string[] = [];
    const values: unknown[] = [];

    if (patch.label !== undefined) {
      values.push(patch.label);
      sets.push(`label = $${values.length}`);
    }
    if (patch.is_correct !== undefined) {
      values.push(patch.is_correct);
      sets.push(`is_correct = $${values.length}`);
    }

    values.push(optionId);
    const result = await db.query<OptionDetail>(
      `UPDATE options
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, question_id, label, position, is_correct, created_at`,
      values,
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Option not found during update');
    }
    return row;
  }

  async updateOptionPosition(db: Queryable, optionId: string, position: number): Promise<void> {
    await db.query(`UPDATE options SET position = $2 WHERE id = $1`, [optionId, position]);
  }

  async deleteOptionAndCompact(
    db: Queryable,
    questionId: string,
    optionId: string,
  ): Promise<void> {
    await db.query(`DELETE FROM options WHERE id = $1`, [optionId]);
    await db.query(
      `WITH renumbered AS (
         SELECT id, ROW_NUMBER() OVER (ORDER BY position ASC) - 1 AS new_pos
         FROM options
         WHERE question_id = $1
       )
       UPDATE options o
       SET position = r.new_pos
       FROM renumbered r
       WHERE o.id = r.id`,
      [questionId],
    );
  }

  async touchPresentation(db: Queryable, presentationId: string): Promise<void> {
    await db.query(`UPDATE presentations SET updated_at = now() WHERE id = $1`, [presentationId]);
  }
}

import type { Pool } from 'pg';

export interface PresentationRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface PresentationSummary extends PresentationRow {
  question_count: number;
  first_question_prompt: string | null;
  first_question_option_count: number;
}

export interface OptionDetail {
  id: string;
  question_id: string;
  label: string;
  position: number;
  is_correct: boolean;
  created_at: Date;
}

export interface QuestionDetail {
  id: string;
  presentation_id: string;
  type: string;
  prompt: string;
  position: number;
  settings: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  options: OptionDetail[];
}

export interface PresentationDetail extends PresentationRow {
  questions: QuestionDetail[];
}

interface PresentationJoinRow {
  p_id: string;
  p_owner_id: string;
  p_title: string;
  p_description: string | null;
  p_created_at: Date;
  p_updated_at: Date;
  q_id: string | null;
  q_type: string | null;
  q_prompt: string | null;
  q_position: number | null;
  q_settings: Record<string, unknown> | null;
  q_created_at: Date | null;
  q_updated_at: Date | null;
  o_id: string | null;
  o_label: string | null;
  o_position: number | null;
  o_is_correct: boolean | null;
  o_created_at: Date | null;
}

export class PresentationsRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: {
    ownerId: string;
    title: string;
    description: string | null;
  }): Promise<PresentationRow> {
    const result = await this.pool.query<PresentationRow>(
      `INSERT INTO presentations (owner_id, title, description)
       VALUES ($1, $2, $3)
       RETURNING id, owner_id, title, description, created_at, updated_at`,
      [input.ownerId, input.title, input.description],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to insert presentation');
    }
    return row;
  }

  async listByOwner(
    ownerId: string,
    limit: number,
    offset: number,
  ): Promise<{ items: PresentationSummary[]; total: number }> {
    const [itemsResult, countResult] = await Promise.all([
      this.pool.query<PresentationSummary>(
        `SELECT
           p.id,
           p.owner_id,
           p.title,
           p.description,
           p.created_at,
           p.updated_at,
           COUNT(q.id)::int AS question_count,
           fq.prompt AS first_question_prompt,
           COALESCE(fq.option_count, 0)::int AS first_question_option_count
         FROM presentations p
         LEFT JOIN questions q ON q.presentation_id = p.id
         LEFT JOIN LATERAL (
           SELECT q1.prompt, COUNT(o1.id)::int AS option_count
           FROM questions q1
           LEFT JOIN options o1 ON o1.question_id = q1.id
           WHERE q1.presentation_id = p.id
           GROUP BY q1.id, q1.prompt, q1.position
           ORDER BY q1.position ASC
           LIMIT 1
         ) fq ON true
         WHERE p.owner_id = $1
         GROUP BY p.id, fq.prompt, fq.option_count
         ORDER BY p.updated_at DESC
         LIMIT $2 OFFSET $3`,
        [ownerId, limit, offset],
      ),
      this.pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM presentations WHERE owner_id = $1`,
        [ownerId],
      ),
    ]);

    return {
      items: itemsResult.rows,
      total: countResult.rows[0]?.total ?? 0,
    };
  }

  async findHeaderById(presentationId: string): Promise<PresentationRow | null> {
    const result = await this.pool.query<PresentationRow>(
      `SELECT id, owner_id, title, description, created_at, updated_at
       FROM presentations
       WHERE id = $1`,
      [presentationId],
    );
    return result.rows[0] ?? null;
  }

  async findDetailById(presentationId: string): Promise<PresentationDetail | null> {
    const result = await this.pool.query<PresentationJoinRow>(
      `SELECT
         p.id          AS p_id,
         p.owner_id    AS p_owner_id,
         p.title       AS p_title,
         p.description AS p_description,
         p.created_at  AS p_created_at,
         p.updated_at  AS p_updated_at,
         q.id          AS q_id,
         q.type        AS q_type,
         q.prompt      AS q_prompt,
         q.position    AS q_position,
         q.settings    AS q_settings,
         q.created_at  AS q_created_at,
         q.updated_at  AS q_updated_at,
         o.id          AS o_id,
         o.label       AS o_label,
         o.position    AS o_position,
         o.is_correct  AS o_is_correct,
         o.created_at  AS o_created_at
       FROM presentations p
       LEFT JOIN questions q ON q.presentation_id = p.id
       LEFT JOIN options o   ON o.question_id = q.id
       WHERE p.id = $1
       ORDER BY q.position ASC NULLS LAST, o.position ASC NULLS LAST`,
      [presentationId],
    );

    const first = result.rows[0];
    if (!first) {
      return null;
    }

    const questionMap = new Map<string, QuestionDetail>();
    const questions: QuestionDetail[] = [];

    for (const row of result.rows) {
      if (!row.q_id) continue;

      let question = questionMap.get(row.q_id);
      if (!question) {
        question = {
          id: row.q_id,
          presentation_id: row.p_id,
          type: row.q_type!,
          prompt: row.q_prompt!,
          position: row.q_position!,
          settings: row.q_settings ?? {},
          created_at: row.q_created_at!,
          updated_at: row.q_updated_at!,
          options: [],
        };
        questionMap.set(row.q_id, question);
        questions.push(question);
      }

      if (row.o_id) {
        question.options.push({
          id: row.o_id,
          question_id: row.q_id,
          label: row.o_label!,
          position: row.o_position!,
          is_correct: row.o_is_correct!,
          created_at: row.o_created_at!,
        });
      }
    }

    return {
      id: first.p_id,
      owner_id: first.p_owner_id,
      title: first.p_title,
      description: first.p_description,
      created_at: first.p_created_at,
      updated_at: first.p_updated_at,
      questions,
    };
  }

  async update(
    presentationId: string,
    patch: { title?: string; description?: string | null },
  ): Promise<PresentationRow | null> {
    const sets: string[] = ['updated_at = now()'];
    const values: unknown[] = [];

    if (patch.title !== undefined) {
      values.push(patch.title);
      sets.push(`title = $${values.length}`);
    }
    if (patch.description !== undefined) {
      values.push(patch.description);
      sets.push(`description = $${values.length}`);
    }

    values.push(presentationId);
    const result = await this.pool.query<PresentationRow>(
      `UPDATE presentations
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, owner_id, title, description, created_at, updated_at`,
      values,
    );
    return result.rows[0] ?? null;
  }

  async delete(presentationId: string): Promise<boolean> {
    const result = await this.pool.query(`DELETE FROM presentations WHERE id = $1`, [
      presentationId,
    ]);
    return (result.rowCount ?? 0) > 0;
  }
}

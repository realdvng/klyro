import type { Queryable } from '../../db/pool.js';
import type { SessionStatus } from './session.state-machine.js';

export interface SessionRow {
  id: string;
  presentation_id: string;
  host_user_id: string;
  active_question_id: string | null;
  join_code: string;
  status: SessionStatus;
  voting_locked: boolean;
  results_visible: boolean;
  leaderboard_visible: boolean;
  question_activated_at: Date | null;
  version: string; // pg BIGINT returns string by default
  started_at: Date | null;
  ended_at: Date | null;
  created_at: Date;
}

export interface ActiveQuestionPublic {
  id: string;
  type: string;
  prompt: string;
  position: number;
  options: Array<{
    id: string;
    label: string;
    position: number;
  }>;
}

export interface ParticipantRow {
  id: string;
  session_id: string;
  nickname: string | null;
  joined_at: Date;
  last_seen_at: Date;
}

export interface OptionResultRow {
  option_id: string;
  label: string;
  position: number;
  count: number;
}

export interface VoteRow {
  id: string;
  session_id: string;
  question_id: string;
  participant_id: string;
  option_id: string;
  points_awarded: number;
  updated_at: Date;
}

export interface LeaderboardEntryRow {
  participant_id: string;
  display_name: string;
  has_nickname: boolean;
  total_points: number;
  answers_count: number;
  correct_count: number;
  last_question_points: number;
}

export class SessionsRepository {
  async listSessionsByPresentation(
    db: Queryable,
    presentationId: string,
  ): Promise<Array<SessionRow & { participant_count: number; vote_count: number }>> {
    const result = await db.query<SessionRow & { participant_count: number; vote_count: number }>(
      `SELECT
         s.id, s.presentation_id, s.host_user_id, s.active_question_id,
         s.join_code, s.status, s.voting_locked, s.results_visible,
         s.leaderboard_visible, s.question_activated_at,
         s.version, s.started_at, s.ended_at, s.created_at,
         COALESCE(pc.cnt, 0)::int AS participant_count,
         COALESCE(vc.cnt, 0)::int AS vote_count
       FROM sessions s
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS cnt FROM participants p WHERE p.session_id = s.id
       ) pc ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS cnt FROM votes v WHERE v.session_id = s.id
       ) vc ON true
       WHERE s.presentation_id = $1
       ORDER BY s.created_at DESC`,
      [presentationId],
    );
    return result.rows;
  }

  async findSessionById(db: Queryable, sessionId: string, forUpdate = false): Promise<SessionRow | null> {
    const lock = forUpdate ? 'FOR UPDATE' : '';
    const result = await db.query<SessionRow>(
      `SELECT
         id, presentation_id, host_user_id, active_question_id,
         join_code, status, voting_locked, results_visible,
         leaderboard_visible, question_activated_at,
         version, started_at, ended_at, created_at
       FROM sessions
       WHERE id = $1
       ${lock}`,
      [sessionId],
    );
    return result.rows[0] ?? null;
  }

  async findSessionByJoinCode(db: Queryable, joinCode: string): Promise<SessionRow | null> {
    // Prefer live sessions; if none live, find the most recently ended one so caller gets 410 SESSION_ENDED
    const result = await db.query<SessionRow>(
      `SELECT
         id, presentation_id, host_user_id, active_question_id,
         join_code, status, voting_locked, results_visible,
         leaderboard_visible, question_activated_at,
         version, started_at, ended_at, created_at
       FROM sessions
       WHERE join_code = $1
       ORDER BY (CASE WHEN status IN ('waiting', 'active') THEN 0 ELSE 1 END), created_at DESC
       LIMIT 1`,
      [joinCode],
    );
    return result.rows[0] ?? null;
  }

  async insertSession(
    db: Queryable,
    input: {
      presentationId: string;
      hostUserId: string;
      activeQuestionId: string | null;
      joinCode: string;
      status: SessionStatus;
      startedAt: Date | null;
      questionActivatedAt?: Date | null;
    },
  ): Promise<SessionRow> {
    const result = await db.query<SessionRow>(
      `INSERT INTO sessions (
         presentation_id, host_user_id, active_question_id,
         join_code, status, started_at, question_activated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING
         id, presentation_id, host_user_id, active_question_id,
         join_code, status, voting_locked, results_visible,
         leaderboard_visible, question_activated_at,
         version, started_at, ended_at, created_at`,
      [
        input.presentationId,
        input.hostUserId,
        input.activeQuestionId,
        input.joinCode,
        input.status,
        input.startedAt,
        input.questionActivatedAt ?? input.startedAt,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to insert session');
    }
    return row;
  }

  async updateSessionState(
    db: Queryable,
    sessionId: string,
    patch: {
      status?: SessionStatus;
      active_question_id?: string | null;
      voting_locked?: boolean;
      results_visible?: boolean;
      leaderboard_visible?: boolean;
      question_activated_at?: Date | null;
      started_at?: Date;
      ended_at?: Date;
    },
  ): Promise<SessionRow> {
    const sets: string[] = ['version = version + 1'];
    const values: unknown[] = [];

    if (patch.status !== undefined) {
      values.push(patch.status);
      sets.push(`status = $${values.length}`);
    }
    if (patch.active_question_id !== undefined) {
      values.push(patch.active_question_id);
      sets.push(`active_question_id = $${values.length}`);
    }
    if (patch.voting_locked !== undefined) {
      values.push(patch.voting_locked);
      sets.push(`voting_locked = $${values.length}`);
    }
    if (patch.results_visible !== undefined) {
      values.push(patch.results_visible);
      sets.push(`results_visible = $${values.length}`);
    }
    if (patch.leaderboard_visible !== undefined) {
      values.push(patch.leaderboard_visible);
      sets.push(`leaderboard_visible = $${values.length}`);
    }
    if (patch.question_activated_at !== undefined) {
      values.push(patch.question_activated_at);
      sets.push(`question_activated_at = $${values.length}`);
    }
    if (patch.started_at !== undefined) {
      values.push(patch.started_at);
      sets.push(`started_at = $${values.length}`);
    }
    if (patch.ended_at !== undefined) {
      values.push(patch.ended_at);
      sets.push(`ended_at = $${values.length}`);
    }

    values.push(sessionId);
    const result = await db.query<SessionRow>(
      `UPDATE sessions
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING
         id, presentation_id, host_user_id, active_question_id,
         join_code, status, voting_locked, results_visible,
         leaderboard_visible, question_activated_at,
         version, started_at, ended_at, created_at`,
      values,
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Session not found during update');
    }
    return row;
  }

  async findPresentationQuestionsOrdered(
    db: Queryable,
    presentationId: string,
  ): Promise<Array<{ id: string; type: string; prompt: string; position: number; option_count: number }>> {
    const result = await db.query<{
      id: string;
      type: string;
      prompt: string;
      position: number;
      option_count: number;
    }>(
      `SELECT
         q.id, q.type, q.prompt, q.position,
         COUNT(o.id)::int AS option_count
       FROM questions q
       LEFT JOIN options o ON o.question_id = q.id
       WHERE q.presentation_id = $1
       GROUP BY q.id
       ORDER BY q.position ASC`,
      [presentationId],
    );
    return result.rows;
  }

  async findQuestionForPresentation(
    db: Queryable,
    presentationId: string,
    questionId: string,
  ): Promise<{ id: string; option_count: number } | null> {
    const result = await db.query<{ id: string; option_count: number }>(
      `SELECT q.id, COUNT(o.id)::int AS option_count
       FROM questions q
       LEFT JOIN options o ON o.question_id = q.id
       WHERE q.id = $1 AND q.presentation_id = $2
       GROUP BY q.id`,
      [questionId, presentationId],
    );
    return result.rows[0] ?? null;
  }

  async findActiveQuestionPublic(
    db: Queryable,
    questionId: string,
  ): Promise<ActiveQuestionPublic | null> {
    const result = await db.query<{
      q_id: string;
      q_type: string;
      q_prompt: string;
      q_position: number;
      o_id: string | null;
      o_label: string | null;
      o_position: number | null;
    }>(
      `SELECT
         q.id AS q_id, q.type AS q_type, q.prompt AS q_prompt, q.position AS q_position,
         o.id AS o_id, o.label AS o_label, o.position AS o_position
       FROM questions q
       LEFT JOIN options o ON o.question_id = q.id
       WHERE q.id = $1
       ORDER BY o.position ASC NULLS LAST`,
      [questionId],
    );

    const first = result.rows[0];
    if (!first) return null;

    return {
      id: first.q_id,
      type: first.q_type,
      prompt: first.q_prompt,
      position: first.q_position,
      options: result.rows
        .filter((r) => r.o_id !== null)
        .map((r) => ({
          id: r.o_id!,
          label: r.o_label!,
          position: r.o_position!,
        })),
    };
  }

  async createParticipant(
    db: Queryable,
    sessionId: string,
    tokenHash: string,
    nickname?: string | null,
  ): Promise<ParticipantRow> {
    const cleanNick = nickname?.trim() ? nickname.trim().slice(0, 40) : null;
    const result = await db.query<ParticipantRow>(
      `INSERT INTO participants (session_id, token_hash, nickname)
       VALUES ($1, $2, $3)
       RETURNING id, session_id, nickname, joined_at, last_seen_at`,
      [sessionId, tokenHash, cleanNick],
    );
    const row = result.rows[0];
    if (!row) throw new Error('Failed to create participant');
    return row;
  }

  async findParticipantByTokenHash(
    db: Queryable,
    sessionId: string,
    tokenHash: string,
  ): Promise<ParticipantRow | null> {
    const result = await db.query<ParticipantRow>(
      `SELECT id, session_id, nickname, joined_at, last_seen_at
       FROM participants
       WHERE session_id = $1 AND token_hash = $2`,
      [sessionId, tokenHash],
    );
    return result.rows[0] ?? null;
  }

  async updateParticipantNickname(
    db: Queryable,
    participantId: string,
    nickname: string,
  ): Promise<ParticipantRow> {
    const cleanNick = nickname.trim().slice(0, 40);
    const result = await db.query<ParticipantRow>(
      `UPDATE participants
       SET nickname = $1, last_seen_at = now()
       WHERE id = $2
       RETURNING id, session_id, nickname, joined_at, last_seen_at`,
      [cleanNick, participantId],
    );
    const row = result.rows[0];
    if (!row) throw new Error('Participant not found');
    return row;
  }

  async touchParticipantLastSeen(db: Queryable, participantId: string): Promise<void> {
    await db.query(`UPDATE participants SET last_seen_at = now() WHERE id = $1`, [participantId]);
  }

  async countParticipantsInSession(db: Queryable, sessionId: string): Promise<number> {
    const result = await db.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM participants WHERE session_id = $1`,
      [sessionId],
    );
    return result.rows[0]?.count ?? 0;
  }

  async findOptionAndQuestionMeta(
    db: Queryable,
    optionId: string,
    questionId: string,
  ): Promise<{ is_correct: boolean; settings: Record<string, unknown> } | null> {
    const result = await db.query<{
      is_correct: boolean;
      settings: Record<string, unknown> | null;
    }>(
      `SELECT o.is_correct, q.settings
       FROM options o
       INNER JOIN questions q ON q.id = o.question_id
       WHERE o.id = $1 AND o.question_id = $2`,
      [optionId, questionId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      is_correct: row.is_correct,
      settings: row.settings ?? {},
    };
  }

  async getQuestionCorrectOptionIds(db: Queryable, questionId: string): Promise<string[]> {
    const result = await db.query<{ id: string }>(
      `SELECT id FROM options WHERE question_id = $1 AND is_correct = true ORDER BY position ASC`,
      [questionId],
    );
    return result.rows.map((r) => r.id);
  }

  async upsertVote(
    db: Queryable,
    input: {
      sessionId: string;
      questionId: string;
      participantId: string;
      optionId: string;
      pointsAwarded: number;
    },
  ): Promise<VoteRow> {
    const result = await db.query<VoteRow>(
      `INSERT INTO votes (session_id, question_id, participant_id, option_id, points_awarded)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (session_id, question_id, participant_id)
       DO UPDATE SET
         option_id = EXCLUDED.option_id,
         points_awarded = EXCLUDED.points_awarded,
         updated_at = now()
       RETURNING id, session_id, question_id, participant_id, option_id, points_awarded, updated_at`,
      [
        input.sessionId,
        input.questionId,
        input.participantId,
        input.optionId,
        input.pointsAwarded,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new Error('Failed to upsert vote');
    return row;
  }

  async findParticipantVote(
    db: Queryable,
    sessionId: string,
    questionId: string,
    participantId: string,
  ): Promise<{ option_id: string | null; points_awarded: number } | null> {
    const result = await db.query<{ option_id: string | null; points_awarded: number }>(
      `SELECT option_id, points_awarded
       FROM votes
       WHERE session_id = $1 AND question_id = $2 AND participant_id = $3`,
      [sessionId, questionId, participantId],
    );
    return result.rows[0] ?? null;
  }

  async findParticipantVoteOption(
    db: Queryable,
    sessionId: string,
    questionId: string,
    participantId: string,
  ): Promise<string | null> {
    const row = await this.findParticipantVote(db, sessionId, questionId, participantId);
    return row?.option_id ?? null;
  }

  async getSessionLeaderboard(
    db: Queryable,
    sessionId: string,
    presentationId: string,
    currentQuestionId: string | null,
  ): Promise<{
    has_quiz_scoring: boolean;
    entries: LeaderboardEntryRow[];
  }> {
    const [quizRes, rowsRes] = await Promise.all([
      db.query<{ has_quiz: boolean }>(
        `SELECT EXISTS(
           SELECT 1
           FROM options o
           INNER JOIN questions q ON q.id = o.question_id
           WHERE q.presentation_id = $1 AND o.is_correct = true
         ) AS has_quiz`,
        [presentationId],
      ),
      db.query<LeaderboardEntryRow>(
        `SELECT
           p.id AS participant_id,
           COALESCE(NULLIF(TRIM(p.nickname), ''), 'Player ' || UPPER(LEFT(p.id::text, 4))) AS display_name,
           (p.nickname IS NOT NULL AND TRIM(p.nickname) <> '') AS has_nickname,
           COALESCE(SUM(v.points_awarded), 0)::int AS total_points,
           COUNT(v.id)::int AS answers_count,
           COUNT(v.id) FILTER (WHERE v.points_awarded > 0)::int AS correct_count,
           COALESCE(MAX(CASE WHEN v.question_id = $2 THEN v.points_awarded ELSE 0 END), 0)::int AS last_question_points
         FROM participants p
         LEFT JOIN votes v
           ON v.participant_id = p.id
          AND v.session_id = $1
         WHERE p.session_id = $1
         GROUP BY p.id, p.nickname, p.joined_at
         ORDER BY total_points DESC, correct_count DESC, p.joined_at ASC`,
        [sessionId, currentQuestionId],
      ),
    ]);

    return {
      has_quiz_scoring: Boolean(quizRes.rows[0]?.has_quiz),
      entries: rowsRes.rows,
    };
  }

  async nextResultsVersion(db: Queryable): Promise<number> {
    const result = await db.query<{ version: string }>(
      `SELECT nextval('results_version_seq') AS version`,
    );
    return Number(result.rows[0]?.version ?? 1);
  }

  async getQuestionResults(
    db: Queryable,
    sessionId: string,
    questionId: string,
  ): Promise<OptionResultRow[]> {
    const result = await db.query<OptionResultRow>(
      `SELECT
         o.id AS option_id,
         o.label,
         o.position,
         COUNT(v.id)::int AS count
       FROM options o
       LEFT JOIN votes v
         ON v.option_id = o.id
        AND v.session_id = $1
        AND v.question_id = $2
       WHERE o.question_id = $2
       GROUP BY o.id, o.label, o.position
       ORDER BY o.position ASC`,
      [sessionId, questionId],
    );
    return result.rows;
  }
}

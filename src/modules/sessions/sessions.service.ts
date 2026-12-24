import type { Pool } from 'pg';
import QRCode from 'qrcode';
import { withTransaction } from '../../db/pool.js';
import {
  ForbiddenError,
  GoneError,
  NotFoundError,
  UnauthorizedError,
  UnprocessableEntityError,
} from '../../shared/errors.js';
import type { AuthService } from '../auth/auth.service.js';
import { PresentationsRepository } from '../presentations/presentations.repository.js';
import type {
  ResultsSnapshotData,
  SessionBroadcaster,
  SocketAuthVerifier,
} from '../realtime/room-manager.js';
import {
  assertCanAdvance,
  assertCanEnd,
  assertCanSetVotingLock,
  assertCanStart,
  assertCanVote,
} from './session.state-machine.js';
import {
  SessionsRepository,
  type ActiveQuestionPublic,
  type SessionRow,
} from './sessions.repository.js';
import {
  generateJoinCode,
  generateParticipantToken,
  hashParticipantToken,
  type CastVoteInput,
  type JoinSessionInput,
  type LaunchSessionInput,
  type UpdateSessionInput,
} from './sessions.schemas.js';

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

function formatResultsSnapshot(
  questionId: string,
  rows: Array<{ option_id: string; label: string; position: number; count: number }>,
): ResultsSnapshotData {
  const totalVotes = rows.reduce((sum, r) => sum + r.count, 0);
  return {
    question_id: questionId,
    total_votes: totalVotes,
    options: rows.map((r) => ({
      ...r,
      percentage: totalVotes === 0 ? 0 : Math.round((r.count / totalVotes) * 1000) / 10,
    })),
  };
}

export class SessionsService implements SocketAuthVerifier {
  constructor(
    private readonly pool: Pool,
    private readonly repo: SessionsRepository,
    private readonly presentationsRepo: PresentationsRepository,
    private readonly authService: AuthService,
    private readonly broadcaster?: SessionBroadcaster,
  ) {}

  async launchSession(
    userId: string,
    presentationId: string,
    input: LaunchSessionInput,
  ): Promise<SessionRow> {
    const presentation = await this.presentationsRepo.findHeaderById(presentationId);
    if (!presentation) {
      throw new NotFoundError('Presentation not found.');
    }
    if (presentation.owner_id !== userId) {
      throw new ForbiddenError('You do not have permission to launch this presentation.');
    }

    const questions = await this.repo.findPresentationQuestionsOrdered(this.pool, presentationId);
    if (questions.length === 0) {
      throw new UnprocessableEntityError(
        'Presentation must have at least one question before starting a live session.',
      );
    }
    if (questions.some((q) => q.type === 'multiple_choice' && q.option_count < 2)) {
      throw new UnprocessableEntityError(
        'Every multiple choice question must have at least 2 options.',
      );
    }

    const startImmediately = input?.start_immediately ?? false;
    const firstQuestionId = startImmediately ? (questions[0]?.id ?? null) : null;
    const status = startImmediately ? 'active' : 'waiting';
    const startedAt = startImmediately ? new Date() : null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const joinCode = generateJoinCode();
      try {
        return await this.repo.insertSession(this.pool, {
          presentationId,
          hostUserId: userId,
          activeQuestionId: firstQuestionId,
          joinCode,
          status,
          startedAt,
        });
      } catch (err) {
        if (isUniqueViolation(err) && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    throw new Error('Failed to allocate a unique join code');
  }

  async listSessionsForPresentation(userId: string, presentationId: string) {
    const presentation = await this.presentationsRepo.findHeaderById(presentationId);
    if (!presentation) {
      throw new NotFoundError('Presentation not found.');
    }
    if (presentation.owner_id !== userId) {
      throw new ForbiddenError('You do not have permission to view sessions for this presentation.');
    }
    return this.repo.listSessionsByPresentation(this.pool, presentationId);
  }

  async getSessionDetailForPresenter(
    userId: string,
    sessionId: string,
  ): Promise<{
    session: SessionRow;
    questions: Array<{ id: string; type: string; prompt: string; position: number; option_count: number }>;
    participant_count: number;
  }> {
    const session = await this.repo.findSessionById(this.pool, sessionId);
    if (!session) {
      throw new NotFoundError('Session not found.', { code: 'SESSION_NOT_FOUND' });
    }
    if (session.host_user_id !== userId) {
      throw new ForbiddenError('You do not have permission to manage this session.');
    }

    const [questions, participantCount] = await Promise.all([
      this.repo.findPresentationQuestionsOrdered(this.pool, session.presentation_id),
      this.repo.countParticipantsInSession(this.pool, sessionId),
    ]);

    return {
      session,
      questions,
      participant_count: participantCount,
    };
  }

  async startSession(userId: string, sessionId: string): Promise<SessionRow> {
    const result = await withTransaction(this.pool, async (client) => {
      const session = await this.repo.findSessionById(client, sessionId, true);
      if (!session) {
        throw new NotFoundError('Session not found.');
      }
      if (session.host_user_id !== userId) {
        throw new ForbiddenError('You do not have permission to control this session.');
      }

      assertCanStart(session);

      const questions = await this.repo.findPresentationQuestionsOrdered(
        client,
        session.presentation_id,
      );
      const firstQuestion = questions[0];
      if (!firstQuestion) {
        throw new UnprocessableEntityError('Presentation has no questions.');
      }

      const updated = await this.repo.updateSessionState(client, sessionId, {
        status: 'active',
        active_question_id: firstQuestion.id,
        voting_locked: false,
        started_at: new Date(),
      });

      const activeQuestion = await this.repo.findActiveQuestionPublic(client, firstQuestion.id);
      const resultsRows = await this.repo.getQuestionResults(client, sessionId, firstQuestion.id);
      return { updated, activeQuestion, resultsRows };
    });

    const version = Number(result.updated.version);
    this.broadcaster?.broadcastStateChanged(sessionId, version, {
      status: result.updated.status,
      voting_locked: result.updated.voting_locked,
      results_visible: result.updated.results_visible,
      active_question: result.activeQuestion,
    });
    if (result.activeQuestion) {
      this.broadcaster?.broadcastResultsUpdated(
        sessionId,
        version,
        formatResultsSnapshot(result.activeQuestion.id, result.resultsRows),
        result.updated.results_visible,
      );
    }

    return result.updated;
  }

  async nextQuestion(userId: string, sessionId: string): Promise<SessionRow> {
    const result = await withTransaction(this.pool, async (client) => {
      const session = await this.repo.findSessionById(client, sessionId, true);
      if (!session) {
        throw new NotFoundError('Session not found.');
      }
      if (session.host_user_id !== userId) {
        throw new ForbiddenError('You do not have permission to control this session.');
      }

      assertCanAdvance(session);

      const questions = await this.repo.findPresentationQuestionsOrdered(
        client,
        session.presentation_id,
      );
      const currentIdx = questions.findIndex((q) => q.id === session.active_question_id);
      const nextQ = questions[currentIdx + 1];
      if (!nextQ) {
        throw new UnprocessableEntityError('Already on the last question of the presentation.');
      }

      const updated = await this.repo.updateSessionState(client, sessionId, {
        active_question_id: nextQ.id,
        voting_locked: false,
      });

      const activeQuestion = await this.repo.findActiveQuestionPublic(client, nextQ.id);
      const resultsRows = await this.repo.getQuestionResults(client, sessionId, nextQ.id);
      return { updated, activeQuestion, resultsRows };
    });

    const version = Number(result.updated.version);
    this.broadcaster?.broadcastStateChanged(sessionId, version, {
      status: result.updated.status,
      voting_locked: result.updated.voting_locked,
      results_visible: result.updated.results_visible,
      active_question: result.activeQuestion,
    });
    if (result.activeQuestion) {
      this.broadcaster?.broadcastResultsUpdated(
        sessionId,
        version,
        formatResultsSnapshot(result.activeQuestion.id, result.resultsRows),
        result.updated.results_visible,
      );
    }

    return result.updated;
  }

  async updateSession(
    userId: string,
    sessionId: string,
    input: UpdateSessionInput,
  ): Promise<SessionRow> {
    const result = await withTransaction(this.pool, async (client) => {
      const session = await this.repo.findSessionById(client, sessionId, true);
      if (!session) {
        throw new NotFoundError('Session not found.');
      }
      if (session.host_user_id !== userId) {
        throw new ForbiddenError('You do not have permission to control this session.');
      }

      if (input.active_question_id !== undefined) {
        assertCanAdvance(session);
        const q = await this.repo.findQuestionForPresentation(
          client,
          session.presentation_id,
          input.active_question_id,
        );
        if (!q) {
          throw new UnprocessableEntityError('Question does not belong to this session presentation.');
        }
        if (q.option_count < 2) {
          throw new UnprocessableEntityError('Question must have at least 2 options.');
        }
      }

      if (input.voting_locked !== undefined) {
        assertCanSetVotingLock(session);
      }

      const updated = await this.repo.updateSessionState(client, sessionId, {
        active_question_id: input.active_question_id,
        voting_locked:
          input.voting_locked !== undefined
            ? input.voting_locked
            : input.active_question_id !== undefined
              ? false
              : undefined,
        results_visible: input.results_visible,
      });

      const activeQuestion = updated.active_question_id
        ? await this.repo.findActiveQuestionPublic(client, updated.active_question_id)
        : null;
      const resultsRows = updated.active_question_id
        ? await this.repo.getQuestionResults(client, sessionId, updated.active_question_id)
        : [];

      return { updated, activeQuestion, resultsRows };
    });

    const version = Number(result.updated.version);
    this.broadcaster?.broadcastStateChanged(sessionId, version, {
      status: result.updated.status,
      voting_locked: result.updated.voting_locked,
      results_visible: result.updated.results_visible,
      active_question: result.activeQuestion,
    });
    if (result.activeQuestion) {
      this.broadcaster?.broadcastResultsUpdated(
        sessionId,
        version,
        formatResultsSnapshot(result.activeQuestion.id, result.resultsRows),
        result.updated.results_visible,
      );
    }

    return result.updated;
  }

  async endSession(userId: string, sessionId: string): Promise<SessionRow> {
    const updated = await withTransaction(this.pool, async (client) => {
      const session = await this.repo.findSessionById(client, sessionId, true);
      if (!session) {
        throw new NotFoundError('Session not found.');
      }
      if (session.host_user_id !== userId) {
        throw new ForbiddenError('You do not have permission to end this session.');
      }

      assertCanEnd(session);

      return this.repo.updateSessionState(client, sessionId, {
        status: 'ended',
        voting_locked: true,
        ended_at: new Date(),
      });
    });

    this.broadcaster?.broadcastSessionEnded(
      sessionId,
      Number(updated.version),
      (updated.ended_at ?? new Date()).toISOString(),
    );

    return updated;
  }

  async joinSession(
    input: JoinSessionInput,
    existingRawToken?: string,
  ): Promise<{
    participant: { id: string; session_id: string; token: string };
    session: {
      id: string;
      status: string;
      voting_locked: boolean;
      results_visible: boolean;
      version: number;
      active_question: ActiveQuestionPublic | null;
      my_vote_option_id: string | null;
    };
  }> {
    const session = await this.repo.findSessionByJoinCode(this.pool, input.join_code);
    if (!session) {
      throw new NotFoundError('No live session found with that join code.');
    }
    if (session.status === 'ended') {
      throw new GoneError('This session has already ended.', 'SESSION_ENDED');
    }

    let participantId: string;
    let tokenToReturn: string;

    if (existingRawToken) {
      const existing = await this.repo.findParticipantByTokenHash(
        this.pool,
        session.id,
        hashParticipantToken(existingRawToken),
      );
      if (existing) {
        participantId = existing.id;
        tokenToReturn = existingRawToken;
        await this.repo.touchParticipantLastSeen(this.pool, participantId);
      } else {
        tokenToReturn = generateParticipantToken();
        const created = await this.repo.createParticipant(
          this.pool,
          session.id,
          hashParticipantToken(tokenToReturn),
        );
        participantId = created.id;
      }
    } else {
      tokenToReturn = generateParticipantToken();
      const created = await this.repo.createParticipant(
        this.pool,
        session.id,
        hashParticipantToken(tokenToReturn),
      );
      participantId = created.id;
    }

    const activeQuestion = session.active_question_id
      ? await this.repo.findActiveQuestionPublic(this.pool, session.active_question_id)
      : null;

    const myVoteOptionId = session.active_question_id
      ? await this.repo.findParticipantVoteOption(
          this.pool,
          session.id,
          session.active_question_id,
          participantId,
        )
      : null;

    return {
      participant: {
        id: participantId,
        session_id: session.id,
        token: tokenToReturn,
      },
      session: {
        id: session.id,
        status: session.status,
        voting_locked: session.voting_locked,
        results_visible: session.results_visible,
        version: Number(session.version),
        active_question: activeQuestion,
        my_vote_option_id: myVoteOptionId,
      },
    };
  }

  async getParticipantState(sessionId: string, rawToken: string) {
    const participant = await this.authenticateParticipant(sessionId, rawToken);
    const session = await this.repo.findSessionById(this.pool, sessionId);
    if (!session) {
      throw new NotFoundError('Session not found.');
    }

    const activeQuestion = session.active_question_id
      ? await this.repo.findActiveQuestionPublic(this.pool, session.active_question_id)
      : null;

    const myVoteOptionId = session.active_question_id
      ? await this.repo.findParticipantVoteOption(
          this.pool,
          session.id,
          session.active_question_id,
          participant.id,
        )
      : null;

    return {
      session: {
        id: session.id,
        status: session.status,
        voting_locked: session.voting_locked,
        results_visible: session.results_visible,
        version: Number(session.version),
        active_question: activeQuestion,
        my_vote_option_id: myVoteOptionId,
      },
    };
  }

  async castVote(
    sessionId: string,
    questionId: string,
    rawToken: string,
    input: CastVoteInput,
  ) {
    const participant = await this.authenticateParticipant(sessionId, rawToken);

    const committed = await withTransaction(this.pool, async (client) => {
      // FOR SHARE allows concurrent votes in parallel while serializing against presenter state changes (FOR UPDATE)
      const sessionResult = await client.query<SessionRow>(
        `SELECT
           id, presentation_id, host_user_id, active_question_id,
           join_code, status, voting_locked, results_visible,
           version, started_at, ended_at, created_at
         FROM sessions
         WHERE id = $1
         FOR SHARE`,
        [sessionId],
      );
      const session = sessionResult.rows[0];
      if (!session) {
        throw new NotFoundError('Session not found.');
      }

      assertCanVote(session, questionId);

      const validOption = await this.repo.optionBelongsToQuestion(
        client,
        input.option_id,
        questionId,
      );
      if (!validOption) {
        throw new UnprocessableEntityError('Selected option does not belong to this question.');
      }

      const vote = await this.repo.upsertVote(client, {
        sessionId,
        questionId,
        participantId: participant.id,
        optionId: input.option_id,
      });

      return {
        vote,
        resultsVisible: session.results_visible,
      };
    });

    // Query authoritative counts & version AFTER commit so concurrent votes are never missed
    const [resultsVersion, resultsRows] = await Promise.all([
      this.repo.nextResultsVersion(this.pool),
      this.repo.getQuestionResults(this.pool, sessionId, questionId),
    ]);

    const snapshot = formatResultsSnapshot(questionId, resultsRows);
    this.broadcaster?.broadcastResultsUpdated(
      sessionId,
      resultsVersion,
      snapshot,
      committed.resultsVisible,
    );

    return {
      vote: {
        question_id: committed.vote.question_id,
        option_id: committed.vote.option_id,
        updated_at: committed.vote.updated_at,
      },
    };
  }

  async getResultsForPresenter(userId: string, sessionId: string, questionId?: string) {
    const session = await this.repo.findSessionById(this.pool, sessionId);
    if (!session) {
      throw new NotFoundError('Session not found.');
    }
    if (session.host_user_id !== userId) {
      throw new ForbiddenError('You do not have permission to view results for this session.');
    }

    const targetQuestionId = questionId ?? session.active_question_id;
    if (!targetQuestionId) {
      return {
        session_id: session.id,
        question_id: null,
        version: Number(session.version),
        total_votes: 0,
        options: [],
      };
    }

    const rows = await this.repo.getQuestionResults(this.pool, sessionId, targetQuestionId);
    return {
      session_id: session.id,
      version: Number(session.version),
      ...formatResultsSnapshot(targetQuestionId, rows),
    };
  }

  async authenticateParticipant(sessionId: string, rawToken: string) {
    if (!rawToken || !rawToken.startsWith('ptok_')) {
      throw new UnauthorizedError('Invalid participant token.', 'INVALID_PARTICIPANT_TOKEN');
    }
    const participant = await this.repo.findParticipantByTokenHash(
      this.pool,
      sessionId,
      hashParticipantToken(rawToken),
    );
    if (!participant) {
      throw new UnauthorizedError(
        'Participant token is not valid for this session.',
        'INVALID_PARTICIPANT_TOKEN',
      );
    }
    return participant;
  }

  async getSessionQrSvg(sessionId: string, origin: string): Promise<string> {
    const session = await this.repo.findSessionById(this.pool, sessionId);
    if (!session) {
      throw new NotFoundError('Session not found.');
    }
    if (session.status === 'ended') {
      throw new GoneError('This session has already ended.', 'SESSION_ENDED');
    }
    const joinUrl = `${origin}/join/${session.join_code}`;
    return QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 220,
      color: {
        dark: '#111111',
        light: '#ffffff',
      },
    });
  }

  async verifySocketConnection(
    sessionId: string,
    token: string,
    roleHint: string | null,
  ) {
    const session = await this.repo.findSessionById(this.pool, sessionId);
    if (!session) {
      throw new NotFoundError('Session not found.');
    }

    const isParticipantToken = token.startsWith('ptok_') || roleHint === 'participant';

    if (isParticipantToken) {
      if (session.status === 'ended') {
        throw new GoneError('Session has ended.', 'SESSION_ENDED');
      }
      const participant = await this.authenticateParticipant(sessionId, token);
      await this.repo.touchParticipantLastSeen(this.pool, participant.id);

      const activeQuestion = session.active_question_id
        ? await this.repo.findActiveQuestionPublic(this.pool, session.active_question_id)
        : null;
      const myVoteOptionId = session.active_question_id
        ? await this.repo.findParticipantVoteOption(
            this.pool,
            sessionId,
            session.active_question_id,
            participant.id,
          )
        : null;

      const resultsRows =
        session.active_question_id && session.results_visible
          ? await this.repo.getQuestionResults(this.pool, sessionId, session.active_question_id)
          : [];

      return {
        role: 'participant' as const,
        actorId: participant.id,
        version: Number(session.version),
        initialState: {
          status: session.status,
          voting_locked: session.voting_locked,
          results_visible: session.results_visible,
          active_question: activeQuestion,
          my_vote_option_id: myVoteOptionId,
        },
        initialResults:
          session.active_question_id && session.results_visible
            ? formatResultsSnapshot(session.active_question_id, resultsRows)
            : null,
      };
    }

    // Presenter socket auth
    const claims = await this.authService.verifyAccessToken(token);
    if (session.host_user_id !== claims.sub) {
      throw new ForbiddenError('Only the session host can connect as presenter.');
    }

    const activeQuestion = session.active_question_id
      ? await this.repo.findActiveQuestionPublic(this.pool, session.active_question_id)
      : null;
    const resultsRows = session.active_question_id
      ? await this.repo.getQuestionResults(this.pool, sessionId, session.active_question_id)
      : [];

    return {
      role: 'presenter' as const,
      actorId: claims.sub,
      version: Number(session.version),
      initialState: {
        status: session.status,
        voting_locked: session.voting_locked,
        results_visible: session.results_visible,
        active_question: activeQuestion,
      },
      initialResults: session.active_question_id
        ? formatResultsSnapshot(session.active_question_id, resultsRows)
        : null,
    };
  }
}

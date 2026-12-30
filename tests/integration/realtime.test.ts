import { createServer, type Server } from 'node:http';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { runMigrations } from '../../src/db/migrator.js';
import { createPool } from '../../src/db/pool.js';
import { SessionRoomManager } from '../../src/modules/realtime/room-manager.js';

interface WsEvent {
  event: string;
  session_id: string;
  version?: number;
  data: Record<string, unknown>;
}

class TestWsClient {
  public readonly messages: WsEvent[] = [];
  private readonly waiters: Array<(msg: WsEvent) => boolean> = [];

  constructor(public readonly ws: WebSocket) {
    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString('utf8')) as WsEvent;
      this.messages.push(parsed);
      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const done = this.waiters[i]!(parsed);
        if (done) {
          this.waiters.splice(i, 1);
        }
      }
    });
  }

  waitForEvent(
    predicate: (msg: WsEvent) => boolean,
    timeoutMs = 5000,
  ): Promise<WsEvent> {
    const existing = this.messages.find(predicate);
    if (existing) {
      return Promise.resolve(existing);
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for WebSocket event. Received: ${JSON.stringify(this.messages)}`));
      }, timeoutMs);

      this.waiters.push((msg) => {
        if (predicate(msg)) {
          clearTimeout(timer);
          resolve(msg);
          return true;
        }
        return false;
      });
    });
  }

  close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

async function connectWs(url: string): Promise<TestWsClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const client = new TestWsClient(ws);
    ws.once('open', () => resolve(client));
    ws.once('error', (err) => reject(err));
  });
}

describe('Phase 2 Live Sessions, State Rules, and Multi-Client WebSockets', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let server: Server;
  let roomManager: SessionRoomManager;
  let baseUrl: string;
  let wsBaseUrl: string;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('klyro_phase2_test')
      .withUsername('klyro')
      .withPassword('klyro')
      .start();

    const databaseUrl = container.getConnectionUri();
    pool = createPool(databaseUrl);
    await runMigrations(pool);

    const config: AppConfig = {
      NODE_ENV: 'test',
      PORT: 0,
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'phase2-integration-test-secret-over-32-chars',
      JWT_EXPIRES_IN: '1h',
      PG_POOL_MAX: 10,
    };

    roomManager = new SessionRoomManager(60_000);
    const app = createApp(pool, config, roomManager);
    server = createServer(app);
    roomManager.attachToServer(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
  }, 60000);

  afterAll(async () => {
    await roomManager?.closeAll();
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
    await pool?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users CASCADE');
  });

  async function seedDeckWithTwoQuestions() {
    const reg = await request(baseUrl).post('/api/v1/auth/register').send({
      email: 'host@klyro.app',
      password: 'Password123!',
      display_name: 'Host',
    });
    const token = reg.body.access_token as string;

    const pres = await request(baseUrl)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Live Poll Deck' });
    const presentationId = pres.body.presentation.id as string;

    const q1Res = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        prompt: 'Question 1?',
        options: [{ label: 'Alpha' }, { label: 'Beta' }],
      });
    const q1 = q1Res.body.question as {
      id: string;
      options: Array<{ id: string; label: string }>;
    };

    const q2Res = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        prompt: 'Question 2?',
        options: [{ label: 'Red' }, { label: 'Blue' }],
      });
    const q2 = q2Res.body.question as {
      id: string;
      options: Array<{ id: string; label: string }>;
    };

    return { token, presentationId, q1, q2 };
  }

  it('enforces state rules: no votes before start, while locked, on inactive question, or after end', async () => {
    const { token, presentationId, q1, q2 } = await seedDeckWithTwoQuestions();

    // Launch in 'waiting' state
    const launchRes = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/sessions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ start_immediately: false });
    expect(launchRes.status).toBe(201);
    const session = launchRes.body.session as { id: string; join_code: string; status: string };
    expect(session.status).toBe('waiting');

    // Participant joins while waiting
    const joinRes = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code });
    expect(joinRes.status).toBe(200);
    const pToken = joinRes.body.participant.token as string;
    expect(joinRes.body.session.status).toBe('waiting');

    // 1. Vote before start -> 409 SESSION_NOT_ACTIVE
    const voteBeforeStart = await request(baseUrl)
      .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
      .set('X-Participant-Token', pToken)
      .send({ option_id: q1.options[0]!.id });
    expect(voteBeforeStart.status).toBe(409);
    expect(voteBeforeStart.body.error.code).toBe('SESSION_NOT_ACTIVE');

    // Start session
    const startRes = await request(baseUrl)
      .post(`/api/v1/sessions/${session.id}/start`)
      .set('Authorization', `Bearer ${token}`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.session.status).toBe('active');
    expect(startRes.body.session.active_question_id).toBe(q1.id);

    // 2. Vote while active -> 200 OK
    const validVote = await request(baseUrl)
      .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
      .set('X-Participant-Token', pToken)
      .send({ option_id: q1.options[0]!.id });
    expect(validVote.status).toBe(200);

    // Close voting (voting_locked = true)
    const lockRes = await request(baseUrl)
      .patch(`/api/v1/sessions/${session.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ voting_locked: true });
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.session.voting_locked).toBe(true);

    // 3. Vote after close -> 409 VOTING_LOCKED
    const voteWhileLocked = await request(baseUrl)
      .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
      .set('X-Participant-Token', pToken)
      .send({ option_id: q1.options[1]!.id });
    expect(voteWhileLocked.status).toBe(409);
    expect(voteWhileLocked.body.error.code).toBe('VOTING_LOCKED');

    // Advance to Q2
    const nextRes = await request(baseUrl)
      .post(`/api/v1/sessions/${session.id}/next`)
      .set('Authorization', `Bearer ${token}`);
    expect(nextRes.status).toBe(200);
    expect(nextRes.body.session.active_question_id).toBe(q2.id);

    // 4. Vote on previous Q1 -> 409 QUESTION_NOT_ACTIVE
    const voteOldQ = await request(baseUrl)
      .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
      .set('X-Participant-Token', pToken)
      .send({ option_id: q1.options[0]!.id });
    expect(voteOldQ.status).toBe(409);
    expect(voteOldQ.body.error.code).toBe('QUESTION_NOT_ACTIVE');

    // End session
    const endRes = await request(baseUrl)
      .post(`/api/v1/sessions/${session.id}/end`)
      .set('Authorization', `Bearer ${token}`);
    expect(endRes.status).toBe(200);
    expect(endRes.body.session.status).toBe('ended');

    // 5. Vote after end -> 410 SESSION_ENDED
    const voteAfterEnd = await request(baseUrl)
      .put(`/api/v1/sessions/${session.id}/questions/${q2.id}/vote`)
      .set('X-Participant-Token', pToken)
      .send({ option_id: q2.options[0]!.id });
    expect(voteAfterEnd.status).toBe(410);
    expect(voteAfterEnd.body.error.code).toBe('SESSION_ENDED');

    // 6. List sessions for presentation returns participant & vote counts
    const listSessions = await request(baseUrl)
      .get(`/api/v1/presentations/${presentationId}/sessions`)
      .set('Authorization', `Bearer ${token}`);
    expect(listSessions.status).toBe(200);
    expect(listSessions.body.sessions).toHaveLength(1);
    expect(listSessions.body.sessions[0].participant_count).toBe(1);
    expect(listSessions.body.sessions[0].vote_count).toBe(1);
  });

  it('supports multi-client WebSocket rooms, blocks participant presenter commands, and resyncs on reconnect', async () => {
    const { token, presentationId, q1 } = await seedDeckWithTwoQuestions();

    const launchRes = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/sessions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ start_immediately: false });
    const session = launchRes.body.session as { id: string; join_code: string };

    // 3 participants join via short code
    const join1 = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code });
    const join2 = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code });
    const join3 = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code });

    const p1Token = join1.body.participant.token as string;
    const p2Token = join2.body.participant.token as string;
    const p3Token = join3.body.participant.token as string;

    // Unauthenticated WebSocket connection must be rejected
    await expect(connectWs(`${wsBaseUrl}/ws/sessions/${session.id}`)).rejects.toThrow();

    // Connect 1 presenter + 3 participants in the same room
    const presenterWs = await connectWs(
      `${wsBaseUrl}/ws/sessions/${session.id}?role=presenter&token=${encodeURIComponent(token)}`,
    );
    const p1Ws = await connectWs(
      `${wsBaseUrl}/ws/sessions/${session.id}?role=participant&token=${encodeURIComponent(p1Token)}`,
    );
    const p2Ws = await connectWs(
      `${wsBaseUrl}/ws/sessions/${session.id}?role=participant&token=${encodeURIComponent(p2Token)}`,
    );
    const p3Ws = await connectWs(
      `${wsBaseUrl}/ws/sessions/${session.id}?role=participant&token=${encodeURIComponent(p3Token)}`,
    );

    try {
      // Presenter observes connected_count === 3
      const countEvent = await presenterWs.waitForEvent(
        (m) => m.event === 'participant.count_changed' && m.data.connected_count === 3,
      );
      expect(countEvent.data.connected_count).toBe(3);

      // Participant tries to send a presenter command over WS -> rejected with FORBIDDEN
      p1Ws.ws.send(JSON.stringify({ event: 'session.end' }));
      const errEvent = await p1Ws.waitForEvent((m) => m.event === 'error');
      expect(errEvent.data.code).toBe('FORBIDDEN');

      // Presenter starts session -> all 3 participants receive active Q1
      await request(baseUrl)
        .post(`/api/v1/sessions/${session.id}/start`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      for (const pClient of [p1Ws, p2Ws, p3Ws]) {
        const started = await pClient.waitForEvent(
          (m) => m.event === 'session.state_changed' && m.data.status === 'active',
        );
        const activeQ = started.data.active_question as { id: string };
        expect(activeQ.id).toBe(q1.id);
      }

      // 3 participants vote -> presenter receives live results.updated with total_votes = 3
      await Promise.all([
        request(baseUrl)
          .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
          .set('X-Participant-Token', p1Token)
          .send({ option_id: q1.options[0]!.id })
          .expect(200),
        request(baseUrl)
          .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
          .set('X-Participant-Token', p2Token)
          .send({ option_id: q1.options[1]!.id })
          .expect(200),
        request(baseUrl)
          .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
          .set('X-Participant-Token', p3Token)
          .send({ option_id: q1.options[0]!.id })
          .expect(200),
      ]);

      const finalResults = await presenterWs.waitForEvent(
        (m) => m.event === 'results.updated' && m.data.total_votes === 3,
      );
      const opts = finalResults.data.options as Array<{ option_id: string; count: number }>;
      expect(opts.find((o) => o.option_id === q1.options[0]!.id)?.count).toBe(2);
      expect(opts.find((o) => o.option_id === q1.options[1]!.id)?.count).toBe(1);

      // Simulate refresh / network drop on Participant 2: close WS and reconnect
      await p2Ws.close();
      const p2Reconnected = await connectWs(
        `${wsBaseUrl}/ws/sessions/${session.id}?role=participant&token=${encodeURIComponent(p2Token)}`,
      );
      try {
        const resyncState = await p2Reconnected.waitForEvent(
          (m) => m.event === 'session.state_changed',
        );
        expect(resyncState.data.status).toBe('active');
        expect((resyncState.data.active_question as { id: string }).id).toBe(q1.id);
        expect(resyncState.data.my_vote_option_id).toBe(q1.options[1]!.id);
      } finally {
        await p2Reconnected.close();
      }

      // HTTP state resync also returns active question + my_vote_option_id
      const httpState = await request(baseUrl)
        .get(`/api/v1/sessions/${session.id}/state`)
        .set('X-Participant-Token', p2Token);
      expect(httpState.status).toBe(200);
      expect(httpState.body.session.active_question.id).toBe(q1.id);
      expect(httpState.body.session.my_vote_option_id).toBe(q1.options[1]!.id);
    } finally {
      await Promise.all([presenterWs.close(), p1Ws.close(), p2Ws.close(), p3Ws.close()]);
    }
  });

  it('tracks participant nicknames, awards quiz points, and broadcasts the leaderboard', async () => {
    const reg = await request(baseUrl).post('/api/v1/auth/register').send({
      email: 'quiz@klyro.app',
      password: 'Password123!',
      display_name: 'Quiz Host',
    });
    const token = reg.body.access_token as string;

    const pres = await request(baseUrl)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Quiz Night' });
    const presentationId = pres.body.presentation.id as string;

    const q1Res = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        prompt: 'What is 2 + 2?',
        settings: { points_base: 1000, speed_bonus: false },
        options: [
          { label: '4', is_correct: true },
          { label: '5', is_correct: false },
        ],
      });
    const q1 = q1Res.body.question as {
      id: string;
      options: Array<{ id: string; label: string; is_correct: boolean }>;
    };

    const launchRes = await request(baseUrl)
      .post(`/api/v1/presentations/${presentationId}/sessions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ start_immediately: true });
    const session = launchRes.body.session as { id: string; join_code: string };

    // Ada joins with nickname; Grace joins and updates nickname via PATCH /participant
    const adaJoin = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code, nickname: 'Ada' })
      .expect(200);
    expect(adaJoin.body.participant.nickname).toBe('Ada');

    const graceJoin = await request(baseUrl)
      .post('/api/v1/sessions/join')
      .send({ join_code: session.join_code })
      .expect(200);
    const graceToken = graceJoin.body.participant.token as string;

    const nickRes = await request(baseUrl)
      .patch(`/api/v1/sessions/${session.id}/participant`)
      .set('X-Participant-Token', graceToken)
      .send({ nickname: 'Grace' })
      .expect(200);
    expect(nickRes.body.participant.nickname).toBe('Grace');

    const adaToken = adaJoin.body.participant.token as string;
    const adaWs = await connectWs(
      `${wsBaseUrl}/ws/sessions/${session.id}?role=participant&token=${encodeURIComponent(adaToken)}`,
    );

    try {
      // Ada answers correctly, Grace answers wrongly
      await request(baseUrl)
        .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
        .set('X-Participant-Token', adaToken)
        .send({ option_id: q1.options[0]!.id })
        .expect(200);

      await request(baseUrl)
        .put(`/api/v1/sessions/${session.id}/questions/${q1.id}/vote`)
        .set('X-Participant-Token', graceToken)
        .send({ option_id: q1.options[1]!.id })
        .expect(200);

      // While voting is still open, correct_option_ids must NOT leak on participant /state
      const openState = await request(baseUrl)
        .get(`/api/v1/sessions/${session.id}/state`)
        .set('X-Participant-Token', adaToken)
        .expect(200);
      expect(openState.body.session.correct_option_ids).toEqual([]);

      // Presenter locks voting and turns on leaderboard_visible -> participants receive leaderboard.updated & scores
      await request(baseUrl)
        .patch(`/api/v1/sessions/${session.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ voting_locked: true, leaderboard_visible: true })
        .expect(200);

      const lbEvent = await adaWs.waitForEvent((m) => m.event === 'leaderboard.updated');
      const entries = lbEvent.data.entries as Array<{
        display_name: string;
        total_points: number;
        last_question_points: number;
      }>;
      expect(entries[0]?.display_name).toBe('Ada');
      expect(entries[0]?.total_points).toBe(1000);
      expect(entries[0]?.last_question_points).toBe(1000);
      expect(entries[1]?.display_name).toBe('Grace');
      expect(entries[1]?.total_points).toBe(0);

      const lockedState = await request(baseUrl)
        .get(`/api/v1/sessions/${session.id}/state`)
        .set('X-Participant-Token', adaToken)
        .expect(200);
      expect(lockedState.body.session.correct_option_ids).toEqual([q1.options[0]!.id]);
      expect(lockedState.body.session.my_points_awarded).toBe(1000);
      expect(lockedState.body.session.my_rank).toBe(1);

      const presenterLb = await request(baseUrl)
        .get(`/api/v1/sessions/${session.id}/leaderboard`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(presenterLb.body.leaderboard.has_quiz_scoring).toBe(true);
      expect(presenterLb.body.leaderboard.entries).toHaveLength(2);
    } finally {
      await adaWs.close();
    }
  });
});

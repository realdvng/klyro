import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Express } from 'express';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { runMigrations } from '../../src/db/migrator.js';
import { createPool } from '../../src/db/pool.js';

describe('Klyro Phase 1 Core API (Postgres Testcontainer + Supertest)', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let app: Express;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('klyro_test')
      .withUsername('klyro')
      .withPassword('klyro')
      .start();

    const databaseUrl = container.getConnectionUri();
    pool = createPool(databaseUrl);
    await runMigrations(pool);

    const config: AppConfig = {
      NODE_ENV: 'test',
      PORT: 3000,
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'integration-test-jwt-secret-at-least-32-chars',
      JWT_EXPIRES_IN: '1h',
      PG_POOL_MAX: 10,
    };
    app = createApp(pool, config);
  }, 60000);

  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users CASCADE');
  });

  async function registerUser(email: string, displayName = 'Presenter') {
    const res = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
      display_name: displayName,
    });
    expect(res.status).toBe(201);
    return {
      user: res.body.user as { id: string; email: string; display_name: string },
      token: res.body.access_token as string,
    };
  }

  it('returns healthy status from /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('up');
    expect(res.headers['x-request-id']).toMatch(/^req_/);
  });

  it('handles register, case-insensitive duplicate email, login, me, and token-revoking logout', async () => {
    const { token } = await registerUser('Alice@Example.com', 'Alice');

    // Duplicate email (different casing -> caught by CITEXT unique constraint)
    const dupRes = await request(app).post('/api/v1/auth/register').send({
      email: 'alice@example.com',
      password: 'Password123!',
      display_name: 'Alice 2',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    expect(dupRes.body.error.request_id).toBeTruthy();

    // Wrong password
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    // Valid login
    const goodLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'ALICE@example.com',
      password: 'Password123!',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.access_token).toBeTruthy();

    // /me works before logout
    const meBefore = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.user.email).toBe('alice@example.com');

    // Logout revokes token
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(204);

    // Reusing revoked token fails with 401 TOKEN_REVOKED
    const meAfter = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meAfter.status).toBe(401);
    expect(meAfter.body.error.code).toBe('TOKEN_REVOKED');
  });

  it('returns consistent validation error envelopes for bad inputs and malformed JSON', async () => {
    const { token } = await registerUser('val@klyro.app');

    const badValidation = await request(app)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '' });
    expect(badValidation.status).toBe(400);
    expect(badValidation.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(badValidation.body.error.details.issues)).toBe(true);

    const badUuid = await request(app)
      .get('/api/v1/presentations/not-a-uuid')
      .set('Authorization', `Bearer ${token}`);
    expect(badUuid.status).toBe(400);
    expect(badUuid.body.error.code).toBe('VALIDATION_ERROR');

    const badJson = await request(app)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{"title": ');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('BAD_REQUEST');
  });

  it('supports full CRUD for presentations, questions, and options including reordering', async () => {
    const { token } = await registerUser('crud@klyro.app');

    // Create presentation
    const createPres = await request(app)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Distributed Systems 101', description: 'Week 1 quiz' });
    expect(createPres.status).toBe(201);
    const presentationId = createPres.body.presentation.id as string;

    // Create Question 1 with 3 options
    const createQ1 = await request(app)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        prompt: 'What does CAP stand for?',
        options: [
          { label: 'Consistency, Availability, Partition Tolerance', is_correct: true },
          { label: 'Cache, API, Proxy', is_correct: false },
          { label: 'Compute, Auth, Persistence', is_correct: false },
        ],
      });
    expect(createQ1.status).toBe(201);
    const q1Id = createQ1.body.question.id as string;
    const opt3Id = createQ1.body.question.options[2].id as string;
    expect(createQ1.body.question.position).toBe(0);
    expect(createQ1.body.question.options).toHaveLength(3);

    // Create Question 2
    const createQ2 = await request(app)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        prompt: 'Pick a consensus protocol',
        options: [{ label: 'Raft' }, { label: 'Paxos' }],
      });
    expect(createQ2.status).toBe(201);
    const q2Id = createQ2.body.question.id as string;
    expect(createQ2.body.question.position).toBe(1);

    // Reorder questions: [Q2, Q1]
    const reorderRes = await request(app)
      .put(`/api/v1/presentations/${presentationId}/questions/order`)
      .set('Authorization', `Bearer ${token}`)
      .send({ question_ids: [q2Id, q1Id] });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.questions.map((q: { id: string }) => q.id)).toEqual([q2Id, q1Id]);

    // Update Q1 prompt and Option 3 label, then delete Option 3 (leaving 2 options)
    const patchQ1 = await request(app)
      .patch(`/api/v1/questions/${q1Id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ prompt: 'Updated CAP question?' });
    expect(patchQ1.status).toBe(200);
    expect(patchQ1.body.question.prompt).toBe('Updated CAP question?');

    // Reorder options on Q1: swap [opt2, opt1, opt3] then edit and delete opt3
    const q1OptIds = createQ1.body.question.options.map((o: { id: string }) => o.id);
    const reorderOpts = await request(app)
      .put(`/api/v1/questions/${q1Id}/options/order`)
      .set('Authorization', `Bearer ${token}`)
      .send({ option_ids: [q1OptIds[1], q1OptIds[0], q1OptIds[2]] });
    expect(reorderOpts.status).toBe(200);
    expect(reorderOpts.body.options.map((o: { id: string }) => o.id)).toEqual([
      q1OptIds[1],
      q1OptIds[0],
      q1OptIds[2],
    ]);

    const patchOpt = await request(app)
      .patch(`/api/v1/options/${opt3Id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ label: 'Edited Option 3' });
    expect(patchOpt.status).toBe(200);
    expect(patchOpt.body.option.label).toBe('Edited Option 3');

    const delOpt3 = await request(app)
      .delete(`/api/v1/options/${opt3Id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delOpt3.status).toBe(204);

    // Deleting another option from Q1 leaves < 2 options -> 422
    const opt1Id = createQ1.body.question.options[0].id as string;
    const delOpt1 = await request(app)
      .delete(`/api/v1/options/${opt1Id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delOpt1.status).toBe(422);

    // List presentations shows question_count = 2 and first question preview metadata
    const listRes = await request(app)
      .get('/api/v1/presentations')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.presentations[0].question_count).toBe(2);
    expect(listRes.body.presentations[0].first_question_prompt).toBe('Pick a consensus protocol');
    expect(listRes.body.presentations[0].first_question_option_count).toBe(2);

    // Get presentation detail returns ordered questions and options
    const detailRes = await request(app)
      .get(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.presentation.questions.map((q: { id: string }) => q.id)).toEqual([
      q2Id,
      q1Id,
    ]);
    expect(detailRes.body.presentation.questions[1].options).toHaveLength(2);

    // Update presentation title
    const patchPres = await request(app)
      .patch(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Distributed Systems 102' });
    expect(patchPres.status).toBe(200);
    expect(patchPres.body.presentation.title).toBe('Distributed Systems 102');

    // Delete Q2 compacts Q1 back to position 0
    const delQ2 = await request(app)
      .delete(`/api/v1/questions/${q2Id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delQ2.status).toBe(204);

    const afterDelQ2 = await request(app)
      .get(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(afterDelQ2.body.presentation.questions).toHaveLength(1);
    expect(afterDelQ2.body.presentation.questions[0].position).toBe(0);

    // Delete presentation
    const delPres = await request(app)
      .delete(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delPres.status).toBe(204);

    const getMissing = await request(app)
      .get(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getMissing.status).toBe(404);
  });

  it('enforces authorization: User B cannot read, modify, or delete User A presentations, questions, or options', async () => {
    const userA = await registerUser('usera@klyro.app', 'User A');
    const userB = await registerUser('userb@klyro.app', 'User B');

    const presRes = await request(app)
      .post('/api/v1/presentations')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ title: 'User A Private Deck' });
    const presentationId = presRes.body.presentation.id as string;

    const qRes = await request(app)
      .post(`/api/v1/presentations/${presentationId}/questions`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        prompt: 'User A Question',
        options: [{ label: 'Yes' }, { label: 'No' }],
      });
    const questionId = qRes.body.question.id as string;
    const optionId = qRes.body.question.options[0].id as string;

    // User B list should be empty
    const listB = await request(app)
      .get('/api/v1/presentations')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.presentations).toEqual([]);

    // User B attempts on User A's presentation, question, and option must all be 403 Forbidden
    const attempts = [
      request(app)
        .get(`/api/v1/presentations/${presentationId}`)
        .set('Authorization', `Bearer ${userB.token}`),
      request(app)
        .patch(`/api/v1/presentations/${presentationId}`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ title: 'Hacked' }),
      request(app)
        .delete(`/api/v1/presentations/${presentationId}`)
        .set('Authorization', `Bearer ${userB.token}`),
      request(app)
        .post(`/api/v1/presentations/${presentationId}/questions`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ prompt: 'Injected', options: [{ label: '1' }, { label: '2' }] }),
      request(app)
        .put(`/api/v1/presentations/${presentationId}/questions/order`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ question_ids: [questionId] }),
      request(app)
        .patch(`/api/v1/questions/${questionId}`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ prompt: 'Hacked Question' }),
      request(app)
        .delete(`/api/v1/questions/${questionId}`)
        .set('Authorization', `Bearer ${userB.token}`),
      request(app)
        .post(`/api/v1/questions/${questionId}/options`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ label: 'Injected Option' }),
      request(app)
        .patch(`/api/v1/options/${optionId}`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ label: 'Hacked Option' }),
      request(app)
        .delete(`/api/v1/options/${optionId}`)
        .set('Authorization', `Bearer ${userB.token}`),
    ];

    const responses = await Promise.all(attempts);
    for (const r of responses) {
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('FORBIDDEN');
    }

    // Verify User A's data remains untouched
    const verifyA = await request(app)
      .get(`/api/v1/presentations/${presentationId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(verifyA.status).toBe(200);
    expect(verifyA.body.presentation.title).toBe('User A Private Deck');
    expect(verifyA.body.presentation.questions[0].prompt).toBe('User A Question');
  });
});

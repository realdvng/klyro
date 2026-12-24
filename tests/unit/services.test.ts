import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import type { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import { PresentationsService } from '../../src/modules/presentations/presentations.service.js';
import type { PresentationsRepository } from '../../src/modules/presentations/presentations.repository.js';
import { QuestionsService } from '../../src/modules/questions/questions.service.js';
import type { QuestionsRepository } from '../../src/modules/questions/questions.repository.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  UnprocessableEntityError,
} from '../../src/shared/errors.js';

const TEST_CONFIG = {
  JWT_SECRET: 'unit-test-secret-with-more-than-32-characters',
  JWT_EXPIRES_IN: '1h',
};

describe('AuthService business rules', () => {
  it('hashes password with Argon2id and issues verifiable JWT', async () => {
    const createUser = vi.fn().mockImplementation(async (input) => ({
      id: '11111111-1111-4111-8111-111111111111',
      email: input.email,
      display_name: input.displayName,
      created_at: new Date(),
    }));

    const repo = {
      createUser,
      isTokenRevoked: vi.fn().mockResolvedValue(false),
    } as unknown as AuthRepository;

    const service = new AuthService(repo, TEST_CONFIG);
    const result = await service.register({
      email: 'presenter@klyro.app',
      password: 'supersecretpassword',
      display_name: 'Presenter',
    });

    const hashedArg = createUser.mock.calls[0]?.[0]?.passwordHash as string;
    expect(hashedArg.startsWith('$argon2id$')).toBe(true);
    expect(result.access_token).toBeTruthy();

    const claims = await service.verifyAccessToken(result.access_token);
    expect(claims.sub).toBe('11111111-1111-4111-8111-111111111111');
  });

  it('maps Postgres 23505 unique email violation to 409 ConflictError', async () => {
    const repo = {
      createUser: vi.fn().mockRejectedValue({ code: '23505' }),
    } as unknown as AuthRepository;

    const service = new AuthService(repo, TEST_CONFIG);
    await expect(
      service.register({
        email: 'dup@klyro.app',
        password: 'supersecretpassword',
        display_name: 'Dup',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects revoked JWT tokens', async () => {
    const repo = {
      createUser: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        email: 'p@klyro.app',
        display_name: 'P',
        created_at: new Date(),
      }),
      isTokenRevoked: vi.fn().mockResolvedValue(true),
    } as unknown as AuthRepository;

    const service = new AuthService(repo, TEST_CONFIG);
    const { access_token } = await service.register({
      email: 'p@klyro.app',
      password: 'supersecretpassword',
      display_name: 'P',
    });

    await expect(service.verifyAccessToken(access_token)).rejects.toMatchObject({
      statusCode: 401,
      code: 'TOKEN_REVOKED',
    });
  });

  it('rejects unknown email login with generic UnauthorizedError', async () => {
    const repo = {
      findByEmail: vi.fn().mockResolvedValue(null),
    } as unknown as AuthRepository;

    const service = new AuthService(repo, TEST_CONFIG);
    await expect(
      service.login({ email: 'nobody@klyro.app', password: 'password123' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe('PresentationsService authorization rules', () => {
  it('throws ForbiddenError when user B tries to read user A presentation', async () => {
    const repo = {
      findDetailById: vi.fn().mockResolvedValue({
        id: 'pres-1',
        owner_id: 'user-a',
        title: 'Secret Deck',
        description: null,
        created_at: new Date(),
        updated_at: new Date(),
        questions: [],
      }),
    } as unknown as PresentationsRepository;

    const service = new PresentationsService(repo);
    await expect(service.getById('user-b', 'pres-1')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws NotFoundError when presentation does not exist', async () => {
    const repo = {
      findHeaderById: vi.fn().mockResolvedValue(null),
    } as unknown as PresentationsRepository;

    const service = new PresentationsService(repo);
    await expect(service.delete('user-a', 'missing')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('QuestionsService business rules', () => {
  const mockClient = {
    query: vi.fn().mockResolvedValue({ rows: [] }),
    release: vi.fn(),
  };
  const mockPool = {
    connect: vi.fn().mockResolvedValue(mockClient),
  } as unknown as Pool;

  it('rejects unsupported Phase 2+ question types with 422 UnprocessableEntityError', async () => {
    const repo = {} as QuestionsRepository;
    const service = new QuestionsService(mockPool, repo);

    await expect(
      service.createQuestion('user-a', 'pres-1', {
        type: 'word_cloud',
        prompt: 'One word?',
        settings: {},
        options: [{ label: 'A', is_correct: false }, { label: 'B', is_correct: false }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityError);
  });

  it('rejects duplicate question_ids when reordering', async () => {
    const repo = {} as QuestionsRepository;
    const service = new QuestionsService(mockPool, repo);
    const id = '11111111-1111-4111-8111-111111111111';

    await expect(
      service.reorderQuestions('user-a', 'pres-1', { question_ids: [id, id] }),
    ).rejects.toBeInstanceOf(UnprocessableEntityError);
  });

  it('prevents deleting an option if fewer than 2 options would remain', async () => {
    const repo = {
      findOptionWithOwner: vi.fn().mockResolvedValue({
        id: 'opt-1',
        question_id: 'q-1',
        presentation_id: 'pres-1',
        owner_id: 'user-a',
      }),
      listOptionsByQuestion: vi.fn().mockResolvedValue([{ id: 'opt-1' }, { id: 'opt-2' }]),
    } as unknown as QuestionsRepository;

    const service = new QuestionsService(mockPool, repo);
    await expect(service.deleteOption('user-a', 'opt-1')).rejects.toBeInstanceOf(
      UnprocessableEntityError,
    );
  });

  it('prevents adding more than 10 options to a multiple choice question', async () => {
    const tenOptions = Array.from({ length: 10 }, (_, i) => ({ id: `opt-${i}` }));
    const repo = {
      findQuestionWithOwner: vi.fn().mockResolvedValue({
        id: 'q-1',
        presentation_id: 'pres-1',
        owner_id: 'user-a',
      }),
      listOptionsByQuestion: vi.fn().mockResolvedValue(tenOptions),
    } as unknown as QuestionsRepository;

    const service = new QuestionsService(mockPool, repo);
    await expect(
      service.createOption('user-a', 'q-1', { label: '11th Option', is_correct: false }),
    ).rejects.toBeInstanceOf(UnprocessableEntityError);
  });
});

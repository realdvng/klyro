import { describe, expect, it } from 'vitest';
import {
  assertCanAdvance,
  assertCanEnd,
  assertCanSetVotingLock,
  assertCanStart,
  assertCanVote,
} from '../../src/modules/sessions/session.state-machine.js';
import {
  generateJoinCode,
  hashParticipantToken,
  JOIN_CODE_ALPHABET,
  normalizeJoinCode,
} from '../../src/modules/sessions/sessions.schemas.js';
import { computeQuizPoints } from '../../src/modules/sessions/sessions.service.js';
import { ConflictError, GoneError } from '../../src/shared/errors.js';

describe('Phase 2 session helpers & state machine', () => {
  it('normalizes join codes by stripping spaces/hyphens and uppercasing', () => {
    expect(normalizeJoinCode(' k7m-9p2 ')).toBe('K7M9P2');
    expect(normalizeJoinCode('ab cd 23')).toBe('ABCD23');
  });

  it('generates 6-character join codes exclusively from unambiguous alphabet', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateJoinCode();
      expect(code).toHaveLength(6);
      for (const ch of code) {
        expect(JOIN_CODE_ALPHABET).toContain(ch);
      }
    }
  });

  it('hashes participant tokens deterministically with SHA-256', () => {
    const hash1 = hashParticipantToken('ptok_abc');
    const hash2 = hashParticipantToken('ptok_abc');
    expect(hash1).toHaveLength(64);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hashParticipantToken('ptok_xyz'));
  });

  it('rejects voting when session is waiting, locked, ended, or on wrong question', () => {
    expect(() =>
      assertCanVote({ status: 'waiting', active_question_id: 'q1', voting_locked: false }, 'q1'),
    ).toThrowError(ConflictError);

    expect(() =>
      assertCanVote({ status: 'active', active_question_id: 'q1', voting_locked: true }, 'q1'),
    ).toThrowError(ConflictError);

    expect(() =>
      assertCanVote({ status: 'active', active_question_id: 'q2', voting_locked: false }, 'q1'),
    ).toThrowError(ConflictError);

    expect(() =>
      assertCanVote({ status: 'ended', active_question_id: 'q1', voting_locked: false }, 'q1'),
    ).toThrowError(GoneError);
  });

  it('allows voting only when active, unlocked, and matching active_question_id', () => {
    expect(() =>
      assertCanVote({ status: 'active', active_question_id: 'q1', voting_locked: false }, 'q1'),
    ).not.toThrow();
  });

  it('enforces start, advance, lock, and end transitions', () => {
    expect(() =>
      assertCanStart({ status: 'waiting', active_question_id: null, voting_locked: false }),
    ).not.toThrow();
    expect(() =>
      assertCanStart({ status: 'active', active_question_id: 'q1', voting_locked: false }),
    ).toThrowError(ConflictError);
    expect(() =>
      assertCanStart({ status: 'ended', active_question_id: 'q1', voting_locked: true }),
    ).toThrowError(GoneError);

    expect(() =>
      assertCanAdvance({ status: 'waiting', active_question_id: null, voting_locked: false }),
    ).toThrowError(ConflictError);
    expect(() =>
      assertCanSetVotingLock({ status: 'waiting', active_question_id: null, voting_locked: false }),
    ).toThrowError(ConflictError);
    expect(() =>
      assertCanEnd({ status: 'ended', active_question_id: 'q1', voting_locked: true }),
    ).toThrowError(GoneError);
  });

  it('computes quiz points based on correctness, speed bonus, and points_base', () => {
    const start = new Date('2026-12-31T00:00:00.000Z');

    // Wrong option always earns 0
    expect(
      computeQuizPoints({
        isCorrect: false,
        settings: { points_base: 1000, speed_bonus: true, timer_seconds: 30 },
        questionActivatedAt: start,
        now: start,
      }),
    ).toBe(0);

    // Instant correct answer earns full 1000
    expect(
      computeQuizPoints({
        isCorrect: true,
        settings: { points_base: 1000, speed_bonus: true, timer_seconds: 30 },
        questionActivatedAt: start,
        now: start,
      }),
    ).toBe(1000);

    // Halfway through 30s window earns 750
    expect(
      computeQuizPoints({
        isCorrect: true,
        settings: { points_base: 1000, speed_bonus: true, timer_seconds: 30 },
        questionActivatedAt: start,
        now: new Date(start.getTime() + 15_000),
      }),
    ).toBe(750);

    // Fixed points when speed_bonus is disabled
    expect(
      computeQuizPoints({
        isCorrect: true,
        settings: { points_base: 500, speed_bonus: false, timer_seconds: 30 },
        questionActivatedAt: start,
        now: new Date(start.getTime() + 25_000),
      }),
    ).toBe(500);

    // Unscored poll earns 0 even when isCorrect is true
    expect(
      computeQuizPoints({
        isCorrect: true,
        settings: { points_base: 0 },
        questionActivatedAt: start,
        now: start,
      }),
    ).toBe(0);
  });
});

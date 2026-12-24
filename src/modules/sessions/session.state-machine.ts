import { ConflictError, GoneError } from '../../shared/errors.js';

export type SessionStatus = 'waiting' | 'active' | 'ended';

export interface SessionStateSnapshot {
  status: SessionStatus;
  active_question_id: string | null;
  voting_locked: boolean;
}

export function assertCanStart(session: SessionStateSnapshot): void {
  if (session.status === 'ended') {
    throw new GoneError('Cannot start a session that has already ended.', 'SESSION_ENDED');
  }
  if (session.status === 'active') {
    throw new ConflictError('Session is already active.');
  }
}

export function assertCanAdvance(session: SessionStateSnapshot): void {
  if (session.status === 'ended') {
    throw new GoneError('Cannot change questions in an ended session.', 'SESSION_ENDED');
  }
  if (session.status !== 'active') {
    throw new ConflictError(
      'Session must be started before advancing questions.',
      'SESSION_NOT_ACTIVE',
    );
  }
}

export function assertCanSetVotingLock(session: SessionStateSnapshot): void {
  if (session.status === 'ended') {
    throw new GoneError('Cannot lock or unlock voting on an ended session.', 'SESSION_ENDED');
  }
  if (session.status !== 'active') {
    throw new ConflictError(
      'Session must be active before locking or unlocking voting.',
      'SESSION_NOT_ACTIVE',
    );
  }
}

export function assertCanEnd(session: SessionStateSnapshot): void {
  if (session.status === 'ended') {
    throw new GoneError('Session has already ended.', 'SESSION_ENDED');
  }
}

export function assertCanVote(session: SessionStateSnapshot, questionId: string): void {
  if (session.status === 'ended') {
    throw new GoneError('This session has ended.', 'SESSION_ENDED');
  }
  if (session.status !== 'active') {
    throw new ConflictError(
      'Voting has not started yet for this session.',
      'SESSION_NOT_ACTIVE',
    );
  }
  if (session.active_question_id !== questionId) {
    throw new ConflictError('This question is not currently active.', 'QUESTION_NOT_ACTIVE', {
      active_question_id: session.active_question_id,
    });
  }
  if (session.voting_locked) {
    throw new ConflictError('Voting is closed for this question.', 'VOTING_LOCKED');
  }
}

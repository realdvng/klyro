export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_PARTICIPANT_TOKEN'
  | 'TOKEN_REVOKED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_ENDED'
  | 'SESSION_NOT_ACTIVE'
  | 'VOTING_LOCKED'
  | 'VOTE_ALREADY_LOCKED'
  | 'QUESTION_NOT_ACTIVE'
  | 'INVALID_OPTION'
  | 'EMAIL_ALREADY_EXISTS'
  | 'CONFLICT'
  | 'UNPROCESSABLE_ENTITY'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code: ErrorCode = 'BAD_REQUEST', details?: Record<string, unknown>) {
    super(400, code, message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'Authentication required.',
    code: ErrorCode = 'UNAUTHORIZED',
    details?: Record<string, unknown>,
  ) {
    super(401, code, message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'You do not have permission to access this resource.',
    details?: Record<string, unknown>,
  ) {
    super(403, 'FORBIDDEN', message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.', details?: Record<string, unknown>) {
    super(404, 'NOT_FOUND', message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code: ErrorCode = 'CONFLICT', details?: Record<string, unknown>) {
    super(409, code, message, details);
  }
}

export class GoneError extends AppError {
  constructor(message: string, code: ErrorCode = 'SESSION_ENDED', details?: Record<string, unknown>) {
    super(410, code, message, details);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(422, 'UNPROCESSABLE_ENTITY', message, details);
  }
}

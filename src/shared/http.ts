import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { AppError, BadRequestError } from './errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
    authUser?: {
      id: string;
      email: string;
      jti: string;
      exp: number;
    };
  }
}

/**
 * Attaches a unique request_id (reusing incoming X-Request-ID if safe)
 * and echoes it back in the response header for traceability.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const isValidIncoming =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming);
  const requestId = isValidIncoming ? incoming : `req_${randomUUID().replace(/-/g, '')}`;
  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  next();
}

interface ValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

/**
 * Validates req.body, req.params, and/or req.query against Zod schemas before
 * reaching the controller. Express 5 makes req.query read-only on prototype, so
 * validated query is stored via Object.defineProperty or reassigned safely.
 */
export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        Object.defineProperty(req, 'query', {
          value: parsedQuery,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Formats Zod validation failures, malformed JSON syntax errors, and AppErrors
 * into the uniform Phase 0 error envelope: { error: { code, message, details, request_id } }.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? 'req_unknown';

  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Input validation failed.',
        details: { issues: fieldErrors },
        request_id: requestId,
      },
    });
    return;
  }

  // Express JSON parser throws SyntaxError with status 400 on malformed JSON
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    const badReq = new BadRequestError('Malformed JSON request body.');
    res.status(badReq.statusCode).json({
      error: {
        code: badReq.code,
        message: badReq.message,
        request_id: requestId,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        request_id: requestId,
      },
    });
    return;
  }

  // Do not leak internal stack traces or DB details to API callers
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[${requestId}] Unhandled error:`, err);
  }
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
      request_id: requestId,
    },
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
      request_id: req.requestId ?? 'req_unknown',
    },
  });
}

/**
 * Extracts a single route parameter validated by validateRequest({ params }).
 */
export function getRouteParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') {
    throw new BadRequestError(`Invalid route parameter '${name}'.`);
  }
  return value;
}

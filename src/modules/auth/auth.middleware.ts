import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors.js';
import type { AuthService } from './auth.service.js';

export function createRequireAuth(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or invalid Authorization Bearer header.', 'UNAUTHORIZED'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Empty Bearer token.', 'UNAUTHORIZED'));
      return;
    }

    const claims = await authService.verifyAccessToken(token);
    req.authUser = {
      id: claims.sub,
      email: claims.email,
      jti: claims.jti,
      exp: claims.exp,
    };
    next();
  };
}

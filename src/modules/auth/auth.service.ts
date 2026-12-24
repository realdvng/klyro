import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { AppConfig } from '../../config/env.js';
import { ConflictError, UnauthorizedError } from '../../shared/errors.js';
import { AuthRepository, type PublicUser } from './auth.repository.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

// Dummy Argon2id hash verified when login email does not exist, preventing timing enumeration
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3J0aW1pbmc$f7fM2fT9lH2x7x2q1n7vF0yK6pQ0Y1tW6M5gL0p4w3Y';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthResult {
  user: PublicUser;
  access_token: string;
}

function isUniqueEmailViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly config: Pick<AppConfig, 'JWT_SECRET' | 'JWT_EXPIRES_IN'>,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });

    try {
      const user = await this.repo.createUser({
        email: input.email,
        passwordHash,
        displayName: input.display_name,
      });
      const accessToken = this.signToken(user);
      return { user, access_token: accessToken };
    } catch (err) {
      if (isUniqueEmailViolation(err)) {
        throw new ConflictError(
          'An account with this email already exists.',
          'EMAIL_ALREADY_EXISTS',
        );
      }
      throw err;
    }
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const userRow = await this.repo.findByEmail(input.email);
    const hashToVerify = userRow ? userRow.password_hash : DUMMY_ARGON2_HASH;

    let passwordMatches = false;
    try {
      passwordMatches = await argon2.verify(hashToVerify, input.password);
    } catch {
      passwordMatches = false;
    }

    if (!userRow || !passwordMatches) {
      throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const user: PublicUser = {
      id: userRow.id,
      email: userRow.email,
      display_name: userRow.display_name,
      created_at: userRow.created_at,
    };
    const accessToken = this.signToken(user);
    return { user, access_token: accessToken };
  }

  async logout(jti: string, userId: string, expUnixSeconds: number): Promise<void> {
    const expiresAt = new Date(expUnixSeconds * 1000);
    await this.repo.revokeToken(jti, userId, expiresAt);
  }

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.repo.findPublicById(userId);
    if (!user) {
      throw new UnauthorizedError('User account no longer exists.', 'UNAUTHORIZED');
    }
    return user;
  }

  async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    let decoded: jwt.JwtPayload | string;
    try {
      decoded = jwt.verify(token, this.config.JWT_SECRET, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedError('Invalid or expired access token.', 'UNAUTHORIZED');
    }

    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number' ||
      typeof decoded.iat !== 'number'
    ) {
      throw new UnauthorizedError('Malformed access token claims.', 'UNAUTHORIZED');
    }

    const revoked = await this.repo.isTokenRevoked(decoded.jti);
    if (revoked) {
      throw new UnauthorizedError('Access token has been revoked.', 'TOKEN_REVOKED');
    }

    return {
      sub: decoded.sub,
      email: decoded.email,
      jti: decoded.jti,
      iat: decoded.iat,
      exp: decoded.exp,
    };
  }

  private signToken(user: PublicUser): string {
    const jti = randomUUID();
    return jwt.sign(
      { email: user.email },
      this.config.JWT_SECRET,
      {
        algorithm: 'HS256',
        subject: user.id,
        jwtid: jti,
        expiresIn: this.config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      },
    );
  }
}

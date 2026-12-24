import type { Queryable } from '../../db/pool.js';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  created_at: Date;
  updated_at: Date;
}

export type PublicUser = Omit<UserRow, 'password_hash' | 'updated_at'>;

export class AuthRepository {
  constructor(private readonly db: Queryable) {}

  async createUser(input: {
    email: string;
    passwordHash: string;
    displayName: string;
  }): Promise<PublicUser> {
    const result = await this.db.query<PublicUser>(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       RETURNING id, email::text AS email, display_name, created_at`,
      [input.email, input.passwordHash, input.displayName],
    );
    const user = result.rows[0];
    if (!user) {
      throw new Error('Failed to create user record');
    }
    return user;
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    const result = await this.db.query<UserRow>(
      `SELECT id, email::text AS email, password_hash, display_name, created_at, updated_at
       FROM users
       WHERE email = $1`,
      [email],
    );
    return result.rows[0] ?? null;
  }

  async findPublicById(id: string): Promise<PublicUser | null> {
    const result = await this.db.query<PublicUser>(
      `SELECT id, email::text AS email, display_name, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async revokeToken(jti: string, userId: string, expiresAt: Date): Promise<void> {
    await this.db.query(
      `INSERT INTO revoked_tokens (jti, user_id, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (jti) DO NOTHING`,
      [jti, userId, expiresAt],
    );
  }

  async isTokenRevoked(jti: string): Promise<boolean> {
    const result = await this.db.query<{ exists: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM revoked_tokens WHERE jti = $1) AS exists`,
      [jti],
    );
    return result.rows[0]?.exists ?? false;
  }
}

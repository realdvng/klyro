import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env.js';

describe('loadConfig', () => {
  const validEnv = {
    NODE_ENV: 'development',
    PORT: '3000',
    DATABASE_URL: 'postgresql://klyro:secret@localhost:5432/klyro',
    JWT_SECRET: 'a-very-secure-secret-that-is-32-chars-long',
    JWT_EXPIRES_IN: '1d',
  };

  it('parses valid environment configuration with defaults', () => {
    const config = loadConfig(validEnv);
    expect(config.PORT).toBe(3000);
    expect(config.PG_POOL_MAX).toBe(10);
    expect(config.NODE_ENV).toBe('development');
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        DATABASE_URL: undefined,
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects non-postgres DATABASE_URL', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        DATABASE_URL: 'mysql://localhost:3306/klyro',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects JWT_SECRET shorter than 32 characters', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        JWT_SECRET: 'too-short',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rejects out-of-range PORT', () => {
    expect(() =>
      loadConfig({
        ...validEnv,
        PORT: '99999',
      }),
    ).toThrow(/PORT/);
  });
});

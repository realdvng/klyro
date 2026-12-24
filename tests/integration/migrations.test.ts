import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/db/migrator.js';
import { createPool } from '../../src/db/pool.js';

describe('Database migrations on empty Postgres container', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('klyro_mig_test')
      .withUsername('klyro')
      .withPassword('klyro')
      .start();

    pool = createPool(container.getConnectionUri());
  }, 60000);

  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  it('runs cleanly on an empty database and is idempotent on repeat runs', async () => {
    const first = await runMigrations(pool);
    expect(first.applied).toContain('001_phase1_core_schema.sql');
    expect(first.applied).toContain('002_phase2_live_sessions.sql');
    expect(first.skipped).toEqual([]);

    const second = await runMigrations(pool);
    expect(second.applied).toEqual([]);
    expect(second.skipped).toContain('001_phase1_core_schema.sql');
    expect(second.skipped).toContain('002_phase2_live_sessions.sql');

    const tablesResult = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name ASC`,
    );
    const tableNames = tablesResult.rows.map((r) => r.table_name);
    expect(tableNames).toEqual([
      'options',
      'participants',
      'presentations',
      'questions',
      'revoked_tokens',
      'schema_migrations',
      'sessions',
      'users',
      'votes',
    ]);
  });

  it('detects checksum tampering of an already-applied migration', async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), 'klyro-mig-'));
    try {
      const migPath = path.join(tempDir, '001_phase1_core_schema.sql');
      await writeFile(migPath, '-- modified content', 'utf8');

      await expect(runMigrations(pool, tempDir)).rejects.toThrow(/checksum mismatch/i);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});

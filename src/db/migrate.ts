import 'dotenv/config';
import { loadConfig } from '../config/env.js';
import { runMigrations } from './migrator.js';
import { createPool } from './pool.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.DATABASE_URL, config.PG_POOL_MAX);
  try {
    const result = await runMigrations(pool);
    console.log(
      `Migrations complete. Applied: [${result.applied.join(', ')}], Already up to date: [${result.skipped.join(', ')}]`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { runMigrations } from './db/migrator.js';
import { createPool } from './db/pool.js';
import { SessionRoomManager } from './modules/realtime/room-manager.js';

async function start(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.DATABASE_URL, config.PG_POOL_MAX);

  // Ensure database schema is up to date cleanly on startup
  const migrationResult = await runMigrations(pool);
  if (migrationResult.applied.length > 0) {
    console.log(`Applied migrations: ${migrationResult.applied.join(', ')}`);
  }

  const roomManager = new SessionRoomManager();
  const app = createApp(pool, config, roomManager);
  const server = createServer(app);
  roomManager.attachToServer(server);

  server.listen(config.PORT, () => {
    console.log(`Klyro API + WebSocket server listening on port ${config.PORT} (${config.NODE_ENV})`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    await roomManager.closeAll();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});

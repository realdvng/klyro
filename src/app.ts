import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import type { AppConfig } from './config/env.js';
import { createRequireAuth } from './modules/auth/auth.middleware.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { PresentationsRepository } from './modules/presentations/presentations.repository.js';
import { createPresentationsRouter } from './modules/presentations/presentations.routes.js';
import { PresentationsService } from './modules/presentations/presentations.service.js';
import { QuestionsRepository } from './modules/questions/questions.repository.js';
import { createQuestionsRouters } from './modules/questions/questions.routes.js';
import { QuestionsService } from './modules/questions/questions.service.js';
import type { SessionRoomManager } from './modules/realtime/room-manager.js';
import { SessionsRepository } from './modules/sessions/sessions.repository.js';
import { createSessionsRouters } from './modules/sessions/sessions.routes.js';
import { SessionsService } from './modules/sessions/sessions.service.js';
import { errorHandler, notFoundHandler, requestIdMiddleware } from './shared/http.js';

export function createApp(
  pool: Pool,
  config: AppConfig,
  roomManager?: SessionRoomManager,
): Express {
  const app = express();
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, 'public'),
    path.resolve(currentDir, '..', 'dist', 'public'),
    path.resolve(currentDir, '..', 'public'),
  ];
  const publicDir = candidates.find((dir) => existsSync(dir)) ?? candidates[1]!;

  app.use(helmet());
  app.use(express.json({ limit: '256kb' }));
  app.use(requestIdMiddleware);
  app.use(express.static(publicDir));

  // Healthcheck for Docker Compose, load balancers, and smoke verification
  app.get('/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.status(200).json({ status: 'ok', db: 'up', request_id: req.requestId });
    } catch {
      res.status(503).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Database health check failed.',
          request_id: req.requestId,
        },
      });
    }
  });

  // Composition Root (Modular Monolith)
  const authRepo = new AuthRepository(pool);
  const authService = new AuthService(authRepo, config);
  const requireAuth = createRequireAuth(authService);

  const presentationsRepo = new PresentationsRepository(pool);
  const presentationsService = new PresentationsService(presentationsRepo);

  const questionsRepo = new QuestionsRepository();
  const questionsService = new QuestionsService(pool, questionsRepo);
  const { presentationQuestionsRouter, questionsRouter, optionsRouter } =
    createQuestionsRouters(questionsService, requireAuth);

  const sessionsRepo = new SessionsRepository();
  const sessionsService = new SessionsService(
    pool,
    sessionsRepo,
    presentationsRepo,
    authService,
    roomManager,
  );
  roomManager?.setVerifier(sessionsService);
  const { presentationSessionsRouter, sessionsRouter } = createSessionsRouters(
    sessionsService,
    requireAuth,
  );

  // Versioned REST API (/api/v1)
  app.use('/api/v1/auth', createAuthRouter(authService));
  app.use('/api/v1/presentations/:presentationId/questions', presentationQuestionsRouter);
  app.use('/api/v1/presentations/:presentationId/sessions', presentationSessionsRouter);
  app.use('/api/v1/presentations', createPresentationsRouter(presentationsService, requireAuth));
  app.use('/api/v1/questions', questionsRouter);
  app.use('/api/v1/options', optionsRouter);
  app.use('/api/v1/sessions', sessionsRouter);

  // Clean UI routes served by the single server instance
  app.get('/', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
  app.get(['/join', '/join/:code'], (_req, res) => {
    res.sendFile(path.join(publicDir, 'join.html'));
  });
  app.get('/presenter', (_req, res) => {
    res.sendFile(path.join(publicDir, 'presenter.html'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

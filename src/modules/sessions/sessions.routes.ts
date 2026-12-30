import type { Request, Response } from 'express';
import { Router } from 'express';
import { UnauthorizedError } from '../../shared/errors.js';
import { getRouteParam, validateRequest } from '../../shared/http.js';
import { presentationIdParamSchema } from '../presentations/presentations.schemas.js';
import {
  castVoteSchema,
  joinSessionSchema,
  launchSessionSchema,
  resultsQuerySchema,
  sessionIdParamSchema,
  sessionQuestionParamSchema,
  updateParticipantSchema,
  updateSessionSchema,
} from './sessions.schemas.js';
import type { SessionsService } from './sessions.service.js';

function extractParticipantToken(req: Request): string {
  const headerToken = req.header('x-participant-token');
  if (headerToken && headerToken.trim().length > 0) {
    return headerToken.trim();
  }
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.startsWith('Participant ')) {
    return authHeader.slice('Participant '.length).trim();
  }
  throw new UnauthorizedError('Missing participant token.', 'INVALID_PARTICIPANT_TOKEN');
}

export class SessionsController {
  constructor(private readonly service: SessionsService) {}

  listForPresentation = async (req: Request, res: Response): Promise<void> => {
    const sessions = await this.service.listSessionsForPresentation(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
    );
    res.status(200).json({ sessions });
  };

  launch = async (req: Request, res: Response): Promise<void> => {
    const session = await this.service.launchSession(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
      req.body,
    );
    res.status(201).json({ session });
  };

  getDetail = async (req: Request, res: Response): Promise<void> => {
    const detail = await this.service.getSessionDetailForPresenter(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
    );
    res.status(200).json(detail);
  };

  start = async (req: Request, res: Response): Promise<void> => {
    const session = await this.service.startSession(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
    );
    res.status(200).json({ session });
  };

  next = async (req: Request, res: Response): Promise<void> => {
    const session = await this.service.nextQuestion(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
    );
    res.status(200).json({ session });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const session = await this.service.updateSession(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
      req.body,
    );
    res.status(200).json({ session });
  };

  end = async (req: Request, res: Response): Promise<void> => {
    const session = await this.service.endSession(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
    );
    res.status(200).json({ session });
  };

  results = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as { question_id?: string };
    const results = await this.service.getResultsForPresenter(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
      query.question_id,
    );
    res.status(200).json(results);
  };

  join = async (req: Request, res: Response): Promise<void> => {
    const existingToken = req.header('x-participant-token')?.trim() || undefined;
    const payload = await this.service.joinSession(req.body, existingToken);
    res.status(200).json(payload);
  };

  participantState = async (req: Request, res: Response): Promise<void> => {
    const token = extractParticipantToken(req);
    const payload = await this.service.getParticipantState(
      getRouteParam(req, 'sessionId'),
      token,
    );
    res.status(200).json(payload);
  };

  updateParticipant = async (req: Request, res: Response): Promise<void> => {
    const token = extractParticipantToken(req);
    const payload = await this.service.updateParticipantProfile(
      getRouteParam(req, 'sessionId'),
      token,
      req.body,
    );
    res.status(200).json(payload);
  };

  leaderboard = async (req: Request, res: Response): Promise<void> => {
    const leaderboard = await this.service.getLeaderboardForPresenter(
      req.authUser!.id,
      getRouteParam(req, 'sessionId'),
    );
    res.status(200).json({ leaderboard });
  };

  castVote = async (req: Request, res: Response): Promise<void> => {
    const token = extractParticipantToken(req);
    const payload = await this.service.castVote(
      getRouteParam(req, 'sessionId'),
      getRouteParam(req, 'questionId'),
      token,
      req.body,
    );
    res.status(200).json(payload);
  };

  qrSvg = async (req: Request, res: Response): Promise<void> => {
    const rawHost = req.get('host') ?? 'localhost:4100';
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:4100';
    const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https'
      ? 'https'
      : req.protocol;
    const svg = await this.service.getSessionQrSvg(
      getRouteParam(req, 'sessionId'),
      `${proto}://${safeHost}`,
    );
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(svg);
  };
}

export function createSessionsRouters(
  service: SessionsService,
  requireAuth: ReturnType<typeof import('../auth/auth.middleware.js').createRequireAuth>,
): {
  presentationSessionsRouter: Router;
  sessionsRouter: Router;
} {
  const controller = new SessionsController(service);

  const presentationSessionsRouter = Router({ mergeParams: true });
  presentationSessionsRouter.use(requireAuth);
  presentationSessionsRouter.get(
    '/',
    validateRequest({ params: presentationIdParamSchema }),
    controller.listForPresentation,
  );
  presentationSessionsRouter.post(
    '/',
    validateRequest({ params: presentationIdParamSchema, body: launchSessionSchema }),
    controller.launch,
  );

  const sessionsRouter = Router();

  // Accountless participant & QR endpoints
  sessionsRouter.post('/join', validateRequest({ body: joinSessionSchema }), controller.join);
  sessionsRouter.get(
    '/:sessionId/qr.svg',
    validateRequest({ params: sessionIdParamSchema }),
    controller.qrSvg,
  );
  sessionsRouter.get(
    '/:sessionId/state',
    validateRequest({ params: sessionIdParamSchema }),
    controller.participantState,
  );
  sessionsRouter.patch(
    '/:sessionId/participant',
    validateRequest({ params: sessionIdParamSchema, body: updateParticipantSchema }),
    controller.updateParticipant,
  );
  sessionsRouter.put(
    '/:sessionId/questions/:questionId/vote',
    validateRequest({ params: sessionQuestionParamSchema, body: castVoteSchema }),
    controller.castVote,
  );

  // Authenticated presenter control endpoints
  sessionsRouter.get(
    '/:sessionId',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema }),
    controller.getDetail,
  );
  sessionsRouter.get(
    '/:sessionId/leaderboard',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema }),
    controller.leaderboard,
  );
  sessionsRouter.post(
    '/:sessionId/start',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema }),
    controller.start,
  );
  sessionsRouter.post(
    '/:sessionId/next',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema }),
    controller.next,
  );
  sessionsRouter.patch(
    '/:sessionId',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema, body: updateSessionSchema }),
    controller.update,
  );
  sessionsRouter.post(
    '/:sessionId/end',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema }),
    controller.end,
  );
  sessionsRouter.get(
    '/:sessionId/results',
    requireAuth,
    validateRequest({ params: sessionIdParamSchema, query: resultsQuerySchema }),
    controller.results,
  );

  return {
    presentationSessionsRouter,
    sessionsRouter,
  };
}

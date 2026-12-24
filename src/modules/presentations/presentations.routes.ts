import type { Request, Response } from 'express';
import { Router } from 'express';
import { getRouteParam, validateRequest } from '../../shared/http.js';
import {
  createPresentationSchema,
  listPresentationsQuerySchema,
  presentationIdParamSchema,
  updatePresentationSchema,
  type ListPresentationsQuery,
} from './presentations.schemas.js';
import type { PresentationsService } from './presentations.service.js';

export class PresentationsController {
  constructor(private readonly service: PresentationsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListPresentationsQuery;
    const result = await this.service.list(req.authUser!.id, query);
    res.status(200).json(result);
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const presentation = await this.service.create(req.authUser!.id, req.body);
    res.status(201).json({ presentation });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const presentation = await this.service.getById(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
    );
    res.status(200).json({ presentation });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const presentation = await this.service.update(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
      req.body,
    );
    res.status(200).json({ presentation });
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await this.service.delete(req.authUser!.id, getRouteParam(req, 'presentationId'));
    res.status(204).send();
  };
}

export function createPresentationsRouter(
  service: PresentationsService,
  requireAuth: ReturnType<typeof import('../auth/auth.middleware.js').createRequireAuth>,
): Router {
  const router = Router();
  const controller = new PresentationsController(service);

  router.use(requireAuth);

  router.get('/', validateRequest({ query: listPresentationsQuerySchema }), controller.list);
  router.post('/', validateRequest({ body: createPresentationSchema }), controller.create);
  router.get(
    '/:presentationId',
    validateRequest({ params: presentationIdParamSchema }),
    controller.getById,
  );
  router.patch(
    '/:presentationId',
    validateRequest({ params: presentationIdParamSchema, body: updatePresentationSchema }),
    controller.update,
  );
  router.delete(
    '/:presentationId',
    validateRequest({ params: presentationIdParamSchema }),
    controller.delete,
  );

  return router;
}

import type { Request, Response } from 'express';
import { Router } from 'express';
import { getRouteParam, validateRequest } from '../../shared/http.js';
import { presentationIdParamSchema } from '../presentations/presentations.schemas.js';
import {
  createOptionSchema,
  createQuestionSchema,
  optionIdParamSchema,
  questionIdParamSchema,
  reorderOptionsSchema,
  reorderQuestionsSchema,
  updateOptionSchema,
  updateQuestionSchema,
} from './questions.schemas.js';
import type { QuestionsService } from './questions.service.js';

export class QuestionsController {
  constructor(private readonly service: QuestionsService) {}

  createQuestion = async (req: Request, res: Response): Promise<void> => {
    const question = await this.service.createQuestion(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
      req.body,
    );
    res.status(201).json({ question });
  };

  reorderQuestions = async (req: Request, res: Response): Promise<void> => {
    const questions = await this.service.reorderQuestions(
      req.authUser!.id,
      getRouteParam(req, 'presentationId'),
      req.body,
    );
    res.status(200).json({ questions });
  };

  updateQuestion = async (req: Request, res: Response): Promise<void> => {
    const question = await this.service.updateQuestion(
      req.authUser!.id,
      getRouteParam(req, 'questionId'),
      req.body,
    );
    res.status(200).json({ question });
  };

  deleteQuestion = async (req: Request, res: Response): Promise<void> => {
    await this.service.deleteQuestion(req.authUser!.id, getRouteParam(req, 'questionId'));
    res.status(204).send();
  };

  createOption = async (req: Request, res: Response): Promise<void> => {
    const option = await this.service.createOption(
      req.authUser!.id,
      getRouteParam(req, 'questionId'),
      req.body,
    );
    res.status(201).json({ option });
  };

  reorderOptions = async (req: Request, res: Response): Promise<void> => {
    const options = await this.service.reorderOptions(
      req.authUser!.id,
      getRouteParam(req, 'questionId'),
      req.body,
    );
    res.status(200).json({ options });
  };

  updateOption = async (req: Request, res: Response): Promise<void> => {
    const option = await this.service.updateOption(
      req.authUser!.id,
      getRouteParam(req, 'optionId'),
      req.body,
    );
    res.status(200).json({ option });
  };

  deleteOption = async (req: Request, res: Response): Promise<void> => {
    await this.service.deleteOption(req.authUser!.id, getRouteParam(req, 'optionId'));
    res.status(204).send();
  };
}

export function createQuestionsRouters(
  service: QuestionsService,
  requireAuth: ReturnType<typeof import('../auth/auth.middleware.js').createRequireAuth>,
): {
  presentationQuestionsRouter: Router;
  questionsRouter: Router;
  optionsRouter: Router;
} {
  const controller = new QuestionsController(service);

  const presentationQuestionsRouter = Router({ mergeParams: true });
  presentationQuestionsRouter.use(requireAuth);
  presentationQuestionsRouter.post(
    '/',
    validateRequest({ params: presentationIdParamSchema, body: createQuestionSchema }),
    controller.createQuestion,
  );
  presentationQuestionsRouter.put(
    '/order',
    validateRequest({ params: presentationIdParamSchema, body: reorderQuestionsSchema }),
    controller.reorderQuestions,
  );

  const questionsRouter = Router();
  questionsRouter.use(requireAuth);
  questionsRouter.patch(
    '/:questionId',
    validateRequest({ params: questionIdParamSchema, body: updateQuestionSchema }),
    controller.updateQuestion,
  );
  questionsRouter.delete(
    '/:questionId',
    validateRequest({ params: questionIdParamSchema }),
    controller.deleteQuestion,
  );
  questionsRouter.post(
    '/:questionId/options',
    validateRequest({ params: questionIdParamSchema, body: createOptionSchema }),
    controller.createOption,
  );
  questionsRouter.put(
    '/:questionId/options/order',
    validateRequest({ params: questionIdParamSchema, body: reorderOptionsSchema }),
    controller.reorderOptions,
  );

  const optionsRouter = Router();
  optionsRouter.use(requireAuth);
  optionsRouter.patch(
    '/:optionId',
    validateRequest({ params: optionIdParamSchema, body: updateOptionSchema }),
    controller.updateOption,
  );
  optionsRouter.delete(
    '/:optionId',
    validateRequest({ params: optionIdParamSchema }),
    controller.deleteOption,
  );

  return {
    presentationQuestionsRouter,
    questionsRouter,
    optionsRouter,
  };
}

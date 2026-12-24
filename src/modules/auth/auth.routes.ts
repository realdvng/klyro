import type { Request, Response } from 'express';
import { Router } from 'express';
import { validateRequest } from '../../shared/http.js';
import { createRequireAuth } from './auth.middleware.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export class AuthController {
  constructor(private readonly service: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.register(req.body);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.service.login(req.body);
    res.status(200).json(result);
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const auth = req.authUser!;
    await this.service.logout(auth.jti, auth.id, auth.exp);
    res.status(204).send();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const user = await this.service.getCurrentUser(req.authUser!.id);
    res.status(200).json({ user });
  };
}

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();
  const controller = new AuthController(authService);
  const requireAuth = createRequireAuth(authService);

  router.post('/register', validateRequest({ body: registerSchema }), controller.register);
  router.post('/login', validateRequest({ body: loginSchema }), controller.login);
  router.post('/logout', requireAuth, controller.logout);
  router.get('/me', requireAuth, controller.me);

  return router;
}

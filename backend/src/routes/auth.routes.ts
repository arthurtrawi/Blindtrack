import { Router } from 'express';
import { env } from '../config/env.js';
import * as authController from '../controllers/auth.controller.js';
import { authenticatePermitindoSenhaProvisoria } from '../middlewares/authenticate.js';
import { criarLimiteLogin } from '../middlewares/rate-limit.js';
import { validate } from '../middlewares/validate.js';
import { alterarSenhaSchema, loginSchema } from '../validators/auth.schema.js';

export const authRoutes: Router = Router();

const limiteLogin = criarLimiteLogin({
  max: env.LOGIN_RATE_LIMIT_MAX,
  janelaMinutos: env.LOGIN_RATE_LIMIT_WINDOW_MINUTES,
});

// Público (com limite de tentativas falhas por IP)
authRoutes.post('/login', limiteLogin, validate({ body: loginSchema }), authController.login);
// Apaga o cookie de sessão (P8). Não exige sessão válida: sair deve funcionar mesmo com token expirado.
authRoutes.post('/logout', authController.logout);

// Qualquer usuário autenticado, inclusive CLIENTE e quem ainda tem senha provisória:
// são as únicas rotas liberadas antes da troca obrigatória.
authRoutes.get('/me', authenticatePermitindoSenhaProvisoria, authController.me);
authRoutes.patch(
  '/senha',
  authenticatePermitindoSenhaProvisoria,
  validate({ body: alterarSenhaSchema }),
  authController.alterarSenha,
);

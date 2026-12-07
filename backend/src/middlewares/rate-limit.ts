/**
 * Limites de requisições por IP (RNF05), contra força bruta e abuso.
 * São fábricas para que os testes criem limitadores com limites pequenos.
 */
import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from '../utils/app-error.js';

export interface OpcoesLimite {
  max: number;
  janelaMinutos: number;
}

interface OpcoesLimiteGeral extends OpcoesLimite {
  /** O que o usuário estava tentando fazer (entra na mensagem do 429). */
  acao: string;
  /** true: só requisições que falharam contam (usuário legítimo não é barrado). */
  somenteFalhas: boolean;
}

export function criarLimite({
  max,
  janelaMinutos,
  acao,
  somenteFalhas,
}: OpcoesLimiteGeral): RateLimitRequestHandler {
  return rateLimit({
    windowMs: janelaMinutos * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: somenteFalhas,
    handler: (_req, _res, next) => {
      next(
        new AppError(
          `Muitas tentativas de ${acao}. Tente novamente em ${janelaMinutos} minutos.`,
          429,
          'TOO_MANY_REQUESTS',
        ),
      );
    },
  });
}

/** Login: só tentativas que falharam contam. */
export function criarLimiteLogin(opcoes: OpcoesLimite): RateLimitRequestHandler {
  return criarLimite({ ...opcoes, acao: 'login', somenteFalhas: true });
}

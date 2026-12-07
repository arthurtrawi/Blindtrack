import type { Request, Response } from 'express';
import * as authService from '../services/auth.service.js';
import { contextoDe } from '../utils/contexto-requisicao.js';
import {
  NOME_COOKIE_SESSAO,
  opcoesCookieSessao,
  opcoesLimparCookieSessao,
  requisicaoDoApp,
} from '../utils/cookie-sessao.js';
import type { AlterarSenhaInput, LoginInput } from '../validators/auth.schema.js';

/**
 * Sempre define o cookie de sessão HttpOnly. O token também vai no corpo para clientes de
 * API (Swagger, curl), EXCETO quando a requisição vem do front-end (X-Requested-With):
 * assim o JavaScript da página nunca tem acesso ao token (ADR-26).
 */
export async function login(req: Request<unknown, unknown, LoginInput>, res: Response): Promise<void> {
  const resultado = await authService.login(req.body, {
    requestId: typeof req.id === 'string' ? req.id : undefined,
    ip: req.ip,
  });
  req.log.info({ usuarioId: resultado.usuario.id, perfil: resultado.usuario.perfil }, 'Login realizado');

  res.cookie(NOME_COOKIE_SESSAO, resultado.token, opcoesCookieSessao(new Date(resultado.expiraEm)));

  if (requisicaoDoApp(req)) {
    const { token: _token, ...semToken } = resultado;
    res.status(200).json({ data: { ...semToken, tipo: 'Cookie' } });
    return;
  }
  res.status(200).json({ data: resultado });
}

/** Encerra a sessão do navegador apagando o cookie. Idempotente; não exige sessão válida. */
export function logout(_req: Request, res: Response): void {
  res.clearCookie(NOME_COOKIE_SESSAO, opcoesLimparCookieSessao());
  res.status(204).send();
}

export function me(req: Request, res: Response): void {
  res.status(200).json({ data: contextoDe(req).usuario });
}

export async function alterarSenha(
  req: Request<unknown, unknown, AlterarSenhaInput>,
  res: Response,
): Promise<void> {
  const ctx = contextoDe(req);
  await authService.alterarPropriaSenha(ctx, req.body);
  // A troca revoga todos os tokens anteriores (ADR-25), em todos os dispositivos.
  if (requisicaoDoApp(req)) {
    // No navegador, quem trocou a senha continua logado: recebe um cookie novo, emitido
    // depois da troca. As demais sessões (outros navegadores, tokens roubados) caem.
    const { token, expiraEm } = authService.gerarToken(ctx.usuario);
    res.cookie(NOME_COOKIE_SESSAO, token, opcoesCookieSessao(expiraEm));
  } else {
    // Clientes de API (Bearer) fazem login de novo com a nova senha.
    res.clearCookie(NOME_COOKIE_SESSAO, opcoesLimparCookieSessao());
  }
  res.status(204).send();
}

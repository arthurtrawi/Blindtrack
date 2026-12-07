import type { Request, Response } from 'express';
import * as authService from '../services/auth.service.js';
import { contextoDe } from '../utils/contexto-requisicao.js';
import {
  NOME_COOKIE_SESSAO,
  opcoesCookieSessao,
  opcoesLimparCookieSessao,
  requisicaoDoApp,
} from '../utils/cookie-sessao.js';
import { executarEmSegundoPlano } from '../utils/segundo-plano.js';
import type {
  AlterarSenhaInput,
  EsqueciSenhaInput,
  LoginInput,
  RedefinirSenhaInput,
} from '../validators/auth.schema.js';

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

const origemDe = (req: Pick<Request, 'id' | 'ip'>) => ({
  requestId: typeof req.id === 'string' ? req.id : undefined,
  ip: req.ip,
});

/**
 * "Esqueci a senha". Responde 202 com a mesma mensagem e sem esperar nada: o pedido é
 * processado depois da resposta. Assim nem o conteúdo nem o TEMPO da resposta revelam se o
 * e-mail está cadastrado.
 */
export function esqueciSenha(req: Request<unknown, unknown, EsqueciSenhaInput>, res: Response): void {
  const { email } = req.body;
  const origem = origemDe(req);
  executarEmSegundoPlano('pedido de redefinição de senha', () =>
    authService.solicitarRedefinicaoSenha(email, origem),
  );
  res.status(202).json({
    data: {
      mensagem: 'Se o e-mail estiver cadastrado, enviaremos em instantes um link para criar uma nova senha.',
    },
  });
}

export async function redefinirSenha(
  req: Request<unknown, unknown, RedefinirSenhaInput>,
  res: Response,
): Promise<void> {
  await authService.redefinirSenha(req.body, origemDe(req));
  // Se havia uma sessão neste navegador, ela já não vale (senha mudou): limpa o cookie.
  res.clearCookie(NOME_COOKIE_SESSAO, opcoesLimparCookieSessao());
  res.status(204).send();
}

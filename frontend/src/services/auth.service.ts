import type { RespostaDados } from '@/types/api';
import type { CredenciaisLogin, RespostaLogin, UsuarioAutenticado } from '@/types/usuario';
import { api } from './api';
import { dados } from './util';

/** O backend define o cookie HttpOnly; como enviamos X-Requested-With, o token não vem no corpo. */
export function login(credenciais: CredenciaisLogin, signal?: AbortSignal): Promise<RespostaLogin> {
  return dados(
    api.post<RespostaDados<RespostaLogin>>('/auth/login', credenciais, { signal, ignorar401: true }),
  );
}

/** Recupera a sessão a partir do cookie. 401 aqui significa apenas "sem sessão". */
export function usuarioAtual(signal?: AbortSignal): Promise<UsuarioAutenticado> {
  return dados(api.get<RespostaDados<UsuarioAutenticado>>('/auth/me', { signal, ignorar401: true }));
}

export async function logout(): Promise<void> {
  await api.post<undefined>('/auth/logout', undefined, { ignorar401: true });
}

/**
 * Troca a própria senha. O backend revoga as outras sessões e devolve um cookie novo para
 * esta (continua logado). Erro 422 SENHA_ATUAL_INCORRETA se a senha atual não conferir.
 */
export async function alterarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  await api.patch<undefined>('/auth/senha', { senhaAtual, novaSenha });
}

/**
 * "Esqueci a senha". A API responde sempre igual (202), exista ou não o e-mail, para não
 * revelar quem tem conta.
 */
export async function esqueciSenha(email: string): Promise<void> {
  await api.post<unknown>('/auth/senha/esqueci', { email }, { ignorar401: true });
}

/** Redefine a senha com o token do link. 422 LINK_REDEFINICAO_INVALIDO: inválido, usado ou expirado. */
export async function redefinirSenha(token: string, novaSenha: string): Promise<void> {
  await api.post<undefined>('/auth/senha/redefinir', { token, novaSenha }, { ignorar401: true });
}

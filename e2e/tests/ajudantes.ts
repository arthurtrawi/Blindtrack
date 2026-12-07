import { expect, type Page } from '@playwright/test';
import { SENHA_E2E } from '../dados.mjs';

/**
 * Preenche e envia o formulário de login, como um usuário faria, e espera a resposta da
 * API (aceita ou recusada). Sem essa espera, navegar logo em seguida cancelaria o login.
 */
export async function entrar(pagina: Page, email: string, senha = SENHA_E2E): Promise<void> {
  await pagina.goto('/login');
  await pagina.getByLabel('E-mail').fill(email);
  await pagina.getByLabel('Senha', { exact: true }).fill(senha);
  const resposta = pagina.waitForResponse(
    (r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST',
  );
  await pagina.getByRole('button', { name: 'Entrar' }).click();
  await resposta;
  // Login aceito: espera a aplicação sair da tela de login antes de seguir.
  if ((await resposta).ok()) await expect(pagina).not.toHaveURL(/\/login/);
}

/** Login recusado: continua na tela de login, com a mensagem genérica. */
export async function esperarLoginRecusado(pagina: Page): Promise<void> {
  await expect(pagina.getByRole('alert')).toContainText('E-mail ou senha inválidos');
  await expect(pagina).toHaveURL(/\/login/);
}

export async function sair(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Sair' }).click();
  await expect(pagina).toHaveURL(/\/login/);
}

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { PASTA_EMAILS, SENHA_E2E } from '../dados.mjs';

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

/** "Sair" fica no menu da conta (avatar no cabeçalho), no painel e no portal. */
export async function sair(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: /^Conta:/ }).click();
  await pagina.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(pagina).toHaveURL(/\/login/);
}

interface EmailGravado {
  para: string;
  assunto: string;
  texto: string;
}

/** Espera chegar (na caixa de saída do E2E) um e-mail para `para` e o devolve. */
export async function esperarEmail(para: string, assunto: RegExp): Promise<EmailGravado> {
  let encontrado: EmailGravado | undefined;
  await expect
    .poll(
      async () => {
        const arquivos = await readdir(PASTA_EMAILS).catch(() => []);
        const emails = await Promise.all(
          arquivos
            .sort()
            .map(async (a) => JSON.parse(await readFile(path.join(PASTA_EMAILS, a), 'utf8')) as EmailGravado),
        );
        encontrado = emails.reverse().find((e) => e.para === para && assunto.test(e.assunto));
        return Boolean(encontrado);
      },
      { message: `e-mail "${assunto.source}" para ${para}`, timeout: 20_000 },
    )
    .toBe(true);
  return encontrado as EmailGravado;
}

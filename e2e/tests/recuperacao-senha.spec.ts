/**
 * "Esqueci a senha" de ponta a ponta: pedido na tela, e-mail com link, nova senha.
 */
import { expect, test } from '@playwright/test';
import { CONTAS } from '../dados.mjs';
import { entrar, esperarEmail, esperarLoginRecusado } from './ajudantes';

test('esqueci a senha: o link do e-mail cria uma nova senha e vale uma vez só', async ({ page }) => {
  const conta = CONTAS.tecnico1;
  const novaSenha = 'RecuperadaE2E-2027';

  await page.goto('/login');
  await page.getByRole('link', { name: 'Esqueci a minha senha' }).click();
  await page.getByLabel('E-mail').fill(conta.email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('Verifique o seu e-mail')).toBeVisible();

  const email = await esperarEmail(conta.email, /Redefinição de senha/);
  const link = /https?:\/\/\S+#token=[A-Za-z0-9_-]{43}/.exec(email.texto)?.[0];
  expect(link, 'link de redefinição no e-mail').toBeTruthy();

  await page.goto(link as string);
  // O token sai da barra de endereço assim que a tela abre.
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await page.getByLabel('Nova senha', { exact: true }).fill(novaSenha);
  await page.getByLabel('Repita a nova senha').fill(novaSenha);
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();

  await expect(page.getByText('Senha redefinida. Entre com a nova senha.')).toBeVisible();
  await esperarEmail(conta.email, /foi alterada/);

  await entrar(page, conta.email);
  await esperarLoginRecusado(page);
  await entrar(page, conta.email, novaSenha);
  await expect(page).toHaveURL(/\/painel/);

  // O mesmo link não serve de novo.
  await page.goto(link as string);
  await page.getByLabel('Nova senha', { exact: true }).fill('OutraSenhaE2E-2028');
  await page.getByLabel('Repita a nova senha').fill('OutraSenhaE2E-2028');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await expect(page.getByText('Link inválido ou expirado')).toBeVisible();
});

/**
 * Etapa A de segurança no sistema real: troca obrigatória da senha provisória e
 * bloqueio de conta com desbloqueio pelo ADMIN.
 */
import { expect, test } from '@playwright/test';
import { CONTAS, SENHA_E2E } from '../dados.mjs';
import { entrar, esperarLoginRecusado, sair } from './ajudantes';

test('senha provisória: o usuário cria a própria senha e só então usa o sistema', async ({ page }) => {
  const novaSenha = 'MinhaSenhaE2E-2027';
  await entrar(page, CONTAS.tecnico2.email);

  await expect(page).toHaveURL(/\/alterar-senha/);
  await expect(page.getByRole('heading', { name: 'Crie a sua senha' })).toBeVisible();
  // Tentar ir direto a outra tela não adianta.
  await page.goto('/painel/ordens');
  await expect(page).toHaveURL(/\/alterar-senha/);

  await page.getByLabel('Senha provisória (atual)').fill(SENHA_E2E);
  await page.getByLabel('Nova senha', { exact: true }).fill(novaSenha);
  await page.getByLabel('Repita a nova senha').fill(novaSenha);
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();

  await expect(page.getByText(/Senha alterada/)).toBeVisible();
  await expect(page).toHaveURL(/\/painel/);
  await sair(page);

  // A senha antiga deixou de valer; a nova funciona e não pede troca de novo.
  await entrar(page, CONTAS.tecnico2.email);
  await esperarLoginRecusado(page);
  await entrar(page, CONTAS.tecnico2.email, novaSenha);
  await expect(page).toHaveURL(/\/painel/);
  await expect(page.getByRole('heading', { name: 'Crie a sua senha' })).toHaveCount(0);
});

test('5 senhas erradas bloqueiam a conta; o ADMIN desbloqueia', async ({ page, browser }) => {
  const conta = CONTAS.atendimento;
  for (let i = 0; i < 5; i++) {
    await entrar(page, conta.email, `SenhaErrada-${i}`);
    await esperarLoginRecusado(page);
  }
  // Bloqueada: nem a senha certa entra (e a mensagem não revela o bloqueio).
  await entrar(page, conta.email);
  await esperarLoginRecusado(page);

  // O ADMIN, em outro navegador, vê o bloqueio e libera a conta.
  const contextoAdmin = await browser.newContext();
  const admin = await contextoAdmin.newPage();
  await entrar(admin, CONTAS.admin.email);
  await admin.goto('/painel/usuarios');
  const item = admin.getByRole('listitem').filter({ hasText: conta.email });
  await expect(item.getByText(/Bloqueado até/)).toBeVisible();
  await item.getByRole('button', { name: `Desbloquear ${conta.nome}` }).click();
  await expect(admin.getByText(new RegExp(`Acesso de ${conta.nome} desbloqueado`))).toBeVisible();
  await expect(item.getByText(/Bloqueado até/)).toHaveCount(0);
  await contextoAdmin.close();

  await entrar(page, conta.email);
  await expect(page).toHaveURL(/\/painel/);
});

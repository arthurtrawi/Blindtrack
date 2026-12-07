/**
 * Login, navegação protegida e saída — o caminho que todo usuário interno percorre.
 */
import { expect, test } from '@playwright/test';
import { CONTAS } from '../dados.mjs';
import { entrar, esperarLoginRecusado, sair } from './ajudantes';

test('sem sessão, o painel leva ao login', async ({ page }) => {
  await page.goto('/painel/ordens');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

test('gestor entra, vê o dashboard e as ordens do seed, e sai', async ({ page }) => {
  await entrar(page, CONTAS.gestor.email);

  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('link', { name: 'Ordens de serviço' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ordens de serviço' })).toBeVisible();
  await expect(page.getByText('Corolla Cross XRE').first()).toBeVisible();

  await sair(page);
  // A sessão acabou de verdade: voltar ao painel exige login de novo.
  await page.goto('/painel');
  await expect(page).toHaveURL(/\/login/);
});

test('senha errada é recusada com mensagem genérica', async ({ page }) => {
  await entrar(page, CONTAS.gestor.email, 'SenhaErrada-123');
  await esperarLoginRecusado(page);
});

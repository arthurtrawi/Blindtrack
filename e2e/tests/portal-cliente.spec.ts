/**
 * Portal do cliente: vê a própria blindagem e nada de outros clientes.
 */
import { expect, test } from '@playwright/test';
import { CONTAS } from '../dados.mjs';
import { entrar } from './ajudantes';

test('cliente vê só o próprio veículo e não acessa o painel interno', async ({ page }) => {
  await entrar(page, CONTAS.cliente.email);

  await expect(page).toHaveURL(/\/portal/);
  await expect(page.getByRole('heading', { name: /Olá, Maria/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Corolla Cross XRE/ })).toBeVisible();
  // O veículo do outro cliente do seed (Hilux, da transportadora) não pode aparecer.
  await expect(page.getByText('Hilux SRX')).toHaveCount(0);

  await page.goto('/painel');
  await expect(page).not.toHaveURL(/\/painel$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toHaveCount(0);
});

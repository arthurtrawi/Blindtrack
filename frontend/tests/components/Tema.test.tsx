/**
 * Tema claro/escuro (D5): escolhido no menu da conta, aplicado como classe "escuro" no
 * <html> e lembrado no localStorage (só a aparência; nada de sessão).
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { instalarApiFalsa, json, renderizarApp, usuarioDe } from '../helpers/api-falsa';
import { paginado } from '../helpers/dados-portal';

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('escuro');
});

async function abrirMenuDaConta() {
  const usuario = userEvent.setup();
  await usuario.click(await screen.findByRole('button', { name: /^Conta:/ }));
  return usuario;
}

describe('Tema', () => {
  it('o menu da conta oferece sistema/claro/escuro como opções de escolha única', async () => {
    instalarApiFalsa({
      'GET /auth/me': () => json({ data: usuarioDe('CLIENTE') }),
      'GET /cliente/minhas-ordens': () => json(paginado([])),
    });
    renderizarApp('/portal');
    const usuario = await abrirMenuDaConta();

    expect(screen.getByRole('menuitemradio', { name: 'Tema do sistema' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await usuario.click(screen.getByRole('menuitemradio', { name: 'Tema escuro' }));

    expect(document.documentElement).toHaveClass('escuro');
    expect(localStorage.getItem('bt-tema')).toBe('escuro');

    await abrirMenuDaConta();
    expect(screen.getByRole('menuitemradio', { name: 'Tema escuro' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await usuario.click(screen.getByRole('menuitemradio', { name: 'Tema claro' }));
    expect(document.documentElement).not.toHaveClass('escuro');
    expect(localStorage.getItem('bt-tema')).toBe('claro');

    await abrirMenuDaConta();
    await usuario.click(screen.getByRole('menuitemradio', { name: 'Tema do sistema' }));
    expect(localStorage.getItem('bt-tema')).toBeNull();
  });
});

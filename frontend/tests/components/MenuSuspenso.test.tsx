/**
 * Menu suspenso (padrão "menu button" do WAI-ARIA): teclado, foco e fechamento.
 * Também cobre o Alerta (papel certo por tom) e as iniciais do avatar.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Alerta } from '@/components/ui/Alerta';
import { MenuSuspenso } from '@/components/ui/MenuSuspenso';
import { iniciais } from '@/utils/formatacao';

function renderizarMenu() {
  const editar = vi.fn();
  const excluir = vi.fn();
  render(
    <MemoryRouter>
      <button type="button">Fora</button>
      <MenuSuspenso
        rotulo="Opções"
        gatilho="⋯"
        itens={[
          { rotulo: 'Editar', aoSelecionar: editar },
          { rotulo: 'Perfil', para: '/perfil' },
          { rotulo: 'Excluir', aoSelecionar: excluir, perigo: true },
        ]}
      />
    </MemoryRouter>,
  );
  return { editar, excluir, botao: screen.getByRole('button', { name: 'Opções' }) };
}

describe('MenuSuspenso', () => {
  it('fechado por padrão; abre com foco no primeiro item', async () => {
    const { botao } = renderizarMenu();
    expect(botao).toHaveAttribute('aria-haspopup', 'menu');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await userEvent.setup().click(botao);

    expect(botao).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'Opções' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toHaveFocus();
    expect(screen.getByRole('menuitem', { name: 'Perfil' })).toHaveAttribute('href', '/perfil');
  });

  it('setas percorrem em círculo, Home/End vão às pontas e Esc devolve o foco', async () => {
    const { botao } = renderizarMenu();
    const usuario = userEvent.setup();
    await usuario.click(botao);

    await usuario.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Perfil' })).toHaveFocus();
    await usuario.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toHaveFocus();
    await usuario.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toHaveFocus();
    await usuario.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toHaveFocus();
    await usuario.keyboard('{Home}');
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toHaveFocus();

    await usuario.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(botao).toHaveFocus();
  });

  it('seta para baixo no botão também abre o menu', async () => {
    const { botao } = renderizarMenu();
    botao.focus();
    await userEvent.setup().keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toHaveFocus();
  });

  it('Enter num item executa a ação e fecha o menu', async () => {
    const { botao, excluir } = renderizarMenu();
    const usuario = userEvent.setup();
    await usuario.click(botao);
    await usuario.keyboard('{End}{Enter}');
    expect(excluir).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('clique fora fecha sem executar nada', async () => {
    const { botao, editar } = renderizarMenu();
    const usuario = userEvent.setup();
    await usuario.click(botao);
    await usuario.click(screen.getByRole('button', { name: 'Fora' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(editar).not.toHaveBeenCalled();
  });
});

describe('Alerta', () => {
  it('erro é anunciado na hora; os demais tons, de forma educada', () => {
    render(
      <>
        <Alerta tom="erro">Falhou</Alerta>
        <Alerta tom="sucesso">Pronto</Alerta>
        <Alerta tom="aviso" papel="nenhum">
          Fixo
        </Alerta>
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
    expect(screen.getByRole('status')).toHaveTextContent('Pronto');
    expect(screen.getByText('Fixo').closest('[role]')).toBeNull();
  });
});

describe('iniciais', () => {
  it.each([
    ['Ana Paula Souza', 'AS'],
    ['  maria  ', 'M'],
    ['', '?'],
  ])('%j → %s', (nome, esperado) => {
    expect(iniciais(nome)).toBe(esperado);
  });
});

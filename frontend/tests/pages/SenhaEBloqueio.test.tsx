/**
 * Etapa A de segurança no front: troca obrigatória da senha provisória, troca voluntária,
 * desbloqueio de conta pelo ADMIN e aviso de bloqueio no login.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { PerfilUsuario } from '@/types/usuario';
import {
  chamadas,
  erroApi,
  instalarApiFalsa,
  json,
  renderizarApp,
  semSessao,
  usuarioDe,
  type RequisicaoFalsa,
} from '../helpers/api-falsa';
import { paginado } from '../helpers/dados-portal';

const provisoria = (perfil: PerfilUsuario) => ({ ...usuarioDe(perfil), deveTrocarSenha: true });

const indicadores = {
  porStatus: { ABERTA: 0, EM_ANDAMENTO: 0, SUSPENSA: 0, PRONTA_PARA_ENTREGA: 0, ENTREGUE: 0, CANCELADA: 0 },
  ordensAtivas: 0,
  ordensAtrasadas: 0,
  entregasProximos7Dias: 0,
  ocorrenciasAtivas: 0,
  etapasEmCurso: 0,
  etapasAtrasadas: 0,
  geradoEm: '2026-12-07T12:00:00.000Z',
};
const rotasDoDashboard = {
  'GET /dashboard/indicadores': () => json({ data: indicadores }),
  'GET /ordens-servico': () => json(paginado([])),
};

async function preencherTroca(atual: string, nova: string, confirmacao = nova) {
  const usuario = userEvent.setup();
  await usuario.type(await screen.findByLabelText(/Senha provisória \(atual\)|Senha atual/), atual);
  await usuario.type(screen.getByLabelText('Nova senha'), nova);
  await usuario.type(screen.getByLabelText('Repita a nova senha'), confirmacao);
  await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
}

describe('Senha provisória: troca obrigatória', () => {
  it('qualquer tela leva à troca de senha, sem menu e com opção de sair', async () => {
    instalarApiFalsa({ 'GET /auth/me': () => json({ data: provisoria('GESTOR') }), ...rotasDoDashboard });
    renderizarApp('/painel/ordens');

    expect(await screen.findByRole('heading', { name: 'Crie a sua senha' })).toBeInTheDocument();
    expect(screen.getByText(/senha provisória/, { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sair sem trocar/ })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Menu principal' })).not.toBeInTheDocument();
    expect(document.title).toBe('Alterar senha · BlindTrack');
  });

  it('valida no navegador: confirmação diferente e senha fraca não chegam à API', async () => {
    const fetch = instalarApiFalsa({ 'GET /auth/me': () => json({ data: provisoria('TECNICO') }) });
    renderizarApp('/alterar-senha');

    await preencherTroca('Provisoria2026', 'NovaSenha2027', 'OutraSenha2027');
    expect(await screen.findByText('As senhas não conferem')).toBeInTheDocument();

    const usuario = userEvent.setup();
    const nova = screen.getByLabelText('Nova senha');
    const confirmacao = screen.getByLabelText('Repita a nova senha');
    await usuario.clear(nova);
    await usuario.type(nova, 'curta');
    await usuario.clear(confirmacao);
    await usuario.type(confirmacao, 'curta');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText(/pelo menos 10 caracteres/)).toBeInTheDocument();

    expect(chamadas(fetch, 'PATCH /auth/senha')).toBe(0);
  });

  it('senha atual incorreta (422) aparece no campo certo', async () => {
    instalarApiFalsa({
      'GET /auth/me': () => json({ data: provisoria('TECNICO') }),
      'PATCH /auth/senha': () => erroApi(422, 'SENHA_ATUAL_INCORRETA', 'Senha atual incorreta'),
    });
    renderizarApp('/alterar-senha');

    await preencherTroca('Errada2026x', 'NovaSenha2027');
    const campo = await screen.findByLabelText('Senha provisória (atual)');
    await waitFor(() => expect(campo).toHaveAccessibleDescription(/Senha atual incorreta/));
  });

  it('troca com sucesso: envia as senhas, libera a conta e vai para a área do perfil', async () => {
    let trocou = false;
    const corpos: unknown[] = [];
    instalarApiFalsa({
      'GET /auth/me': () => json({ data: trocou ? usuarioDe('GESTOR') : provisoria('GESTOR') }),
      'PATCH /auth/senha': ({ corpo }: RequisicaoFalsa) => {
        corpos.push(corpo);
        trocou = true;
        return new Response(null, { status: 204 });
      },
      ...rotasDoDashboard,
    });
    renderizarApp('/painel');

    await preencherTroca('Provisoria2026', 'MinhaSenha2027');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(corpos).toEqual([{ senhaAtual: 'Provisoria2026', novaSenha: 'MinhaSenha2027' }]);
    expect(await screen.findByText(/Senha alterada/)).toBeInTheDocument();
  });

  it('cliente com senha provisória também é levado à troca antes do portal', async () => {
    instalarApiFalsa({ 'GET /auth/me': () => json({ data: provisoria('CLIENTE') }) });
    renderizarApp('/portal');
    expect(await screen.findByRole('heading', { name: 'Crie a sua senha' })).toBeInTheDocument();
  });
});

describe('Troca voluntária', () => {
  it('o menu da conta do painel leva a "Alterar senha"; a tela oferece "Voltar"', async () => {
    instalarApiFalsa({ 'GET /auth/me': () => json({ data: usuarioDe('GESTOR') }), ...rotasDoDashboard });
    renderizarApp('/painel');
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: /^Conta:/ }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Alterar senha' }));

    expect(await screen.findByRole('heading', { name: 'Alterar senha' })).toBeInTheDocument();
    expect(screen.getByLabelText('Senha atual')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/painel');
  });

  it('o portal do cliente também tem "Alterar senha" no menu da conta', async () => {
    instalarApiFalsa({
      'GET /auth/me': () => json({ data: usuarioDe('CLIENTE') }),
      'GET /cliente/minhas-ordens': () => json(paginado([])),
    });
    renderizarApp('/portal');
    await userEvent.setup().click(await screen.findByRole('button', { name: /^Conta:/ }));
    expect(screen.getByRole('menuitem', { name: 'Alterar senha' })).toHaveAttribute('href', '/alterar-senha');
  });
});

describe('Bloqueio de conta', () => {
  const usuarioBloqueado = {
    ...usuarioDe('TECNICO', 'Técnico Bloqueado'),
    ativo: true,
    ultimoLoginEm: null,
    deveTrocarSenha: true,
    bloqueadoAte: new Date(Date.now() + 10 * 60_000).toISOString(),
    createdAt: '2026-11-01T12:00:00.000Z',
    updatedAt: '2026-11-01T12:00:00.000Z',
  };

  it('ADMIN vê a situação da conta e desbloqueia', async () => {
    let desbloqueado = false;
    const fetch = instalarApiFalsa({
      'GET /auth/me': () => json({ data: usuarioDe('ADMIN') }),
      'GET /usuarios': () =>
        json(paginado([desbloqueado ? { ...usuarioBloqueado, bloqueadoAte: null } : usuarioBloqueado])),
      [`POST /usuarios/${usuarioBloqueado.id}/desbloquear`]: () => {
        desbloqueado = true;
        return json({ data: { ...usuarioBloqueado, bloqueadoAte: null } });
      },
    });
    renderizarApp('/painel/usuarios');

    const item = (await screen.findByText('Técnico Bloqueado')).closest('li') as HTMLElement;
    expect(within(item).getByText(/Bloqueado até/)).toBeInTheDocument();
    expect(within(item).getByText('Senha provisória')).toBeInTheDocument();

    await userEvent
      .setup()
      .click(within(item).getByRole('button', { name: 'Desbloquear Técnico Bloqueado' }));

    expect(await screen.findByText(/Acesso de Técnico Bloqueado desbloqueado/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/Bloqueado até/)).not.toBeInTheDocument());
    expect(chamadas(fetch, `POST /usuarios/${usuarioBloqueado.id}/desbloquear`)).toBe(1);
  });

  it('bloqueio já vencido não aparece nem oferece desbloqueio', async () => {
    instalarApiFalsa({
      'GET /auth/me': () => json({ data: usuarioDe('ADMIN') }),
      'GET /usuarios': () =>
        json(paginado([{ ...usuarioBloqueado, bloqueadoAte: '2026-01-01T00:00:00.000Z' }])),
    });
    renderizarApp('/painel/usuarios');

    await screen.findByText('Técnico Bloqueado');
    expect(screen.queryByText(/Bloqueado até/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Desbloquear/ })).not.toBeInTheDocument();
  });

  it('login recusado (401) avisa que várias tentativas bloqueiam o acesso', async () => {
    instalarApiFalsa({
      'GET /auth/me': semSessao,
      'POST /auth/login': () => erroApi(401, 'UNAUTHORIZED', 'E-mail ou senha inválidos'),
    });
    renderizarApp('/login');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'tecnico@exemplo.example');
    await usuario.type(screen.getByLabelText('Senha'), 'SenhaErrada1');
    await usuario.click(screen.getByRole('button', { name: /Entrar/ }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('E-mail ou senha inválidos');
    expect(alerta).toHaveTextContent(/bloqueiam o acesso por alguns minutos/);
  });
});

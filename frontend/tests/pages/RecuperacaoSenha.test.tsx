/**
 * "Esqueci a senha": pedido do link por e-mail e criação da nova senha pelo link.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  chamadas,
  erroApi,
  instalarApiFalsa,
  json,
  renderizarApp,
  semSessao,
  type RequisicaoFalsa,
} from '../helpers/api-falsa';

const TOKEN = 'Ab3_-'.repeat(8) + 'xyz'; // 43 caracteres, formato base64url
const MENSAGEM_202 = { data: { mensagem: 'Se o e-mail estiver cadastrado, enviaremos um link.' } };

describe('Esqueci a senha', () => {
  it('o login leva ao pedido; a confirmação é a mesma exista ou não a conta', async () => {
    const corpos: unknown[] = [];
    instalarApiFalsa({
      'GET /auth/me': semSessao,
      'POST /auth/senha/esqueci': ({ corpo }: RequisicaoFalsa) => {
        corpos.push(corpo);
        return json(MENSAGEM_202, 202);
      },
    });
    renderizarApp('/login');
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('link', { name: 'Esqueci a minha senha' }));
    expect(await screen.findByRole('heading', { name: 'Esqueci a senha' })).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('E-mail'), 'tecnico@exemplo.example');
    await usuario.click(screen.getByRole('button', { name: /Enviar link/ }));

    expect(await screen.findByText('Verifique o seu e-mail')).toBeInTheDocument();
    expect(screen.getByText('tecnico@exemplo.example')).toBeInTheDocument();
    expect(corpos).toEqual([{ email: 'tecnico@exemplo.example' }]);
  });

  it('e-mail inválido não chega à API', async () => {
    const fetch = instalarApiFalsa({ 'GET /auth/me': semSessao });
    renderizarApp('/esqueci-senha');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'nao-e-email');
    await usuario.click(screen.getByRole('button', { name: /Enviar link/ }));

    expect(await screen.findByText('E-mail inválido')).toBeInTheDocument();
    expect(chamadas(fetch, 'POST /auth/senha/esqueci')).toBe(0);
  });

  it('muitos pedidos (429): mostra a mensagem da API', async () => {
    instalarApiFalsa({
      'GET /auth/me': semSessao,
      'POST /auth/senha/esqueci': () =>
        erroApi(
          429,
          'TOO_MANY_REQUESTS',
          'Muitas tentativas de redefinição de senha. Tente novamente em 15 minutos.',
        ),
    });
    renderizarApp('/esqueci-senha');
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('E-mail'), 'tecnico@exemplo.example');
    await usuario.click(screen.getByRole('button', { name: /Enviar link/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Tente novamente em 15 minutos/);
  });
});

describe('Criar nova senha pelo link', () => {
  it('envia o token do link e volta ao login com a confirmação', async () => {
    const corpos: unknown[] = [];
    instalarApiFalsa({
      'GET /auth/me': semSessao,
      'POST /auth/senha/redefinir': ({ corpo }: RequisicaoFalsa) => {
        corpos.push(corpo);
        return new Response(null, { status: 204 });
      },
    });
    renderizarApp(`/redefinir-senha#token=${TOKEN}`);
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'NovaSenha2027');
    await usuario.type(screen.getByLabelText('Repita a nova senha'), 'NovaSenha2027');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByText('Senha redefinida. Entre com a nova senha.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Entrar/ })).toBeInTheDocument();
    expect(corpos).toEqual([{ token: TOKEN, novaSenha: 'NovaSenha2027' }]);
  });

  it('confirmação diferente e senha fraca são barradas no navegador', async () => {
    const fetch = instalarApiFalsa({ 'GET /auth/me': semSessao });
    renderizarApp(`/redefinir-senha#token=${TOKEN}`);
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'NovaSenha2027');
    await usuario.type(screen.getByLabelText('Repita a nova senha'), 'OutraSenha2027');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText('As senhas não conferem')).toBeInTheDocument();

    expect(chamadas(fetch, 'POST /auth/senha/redefinir')).toBe(0);
  });

  it('link usado ou expirado (422): explica e oferece pedir outro', async () => {
    instalarApiFalsa({
      'GET /auth/me': semSessao,
      'POST /auth/senha/redefinir': () =>
        erroApi(422, 'LINK_REDEFINICAO_INVALIDO', 'Este link de redefinição é inválido ou expirou.'),
    });
    renderizarApp(`/redefinir-senha#token=${TOKEN}`);
    const usuario = userEvent.setup();

    await usuario.type(await screen.findByLabelText('Nova senha'), 'NovaSenha2027');
    await usuario.type(screen.getByLabelText('Repita a nova senha'), 'NovaSenha2027');
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pedir um link novo' })).toHaveAttribute(
      'href',
      '/esqueci-senha',
    );
  });

  it('sem token (ou com formato errado) nem mostra o formulário', async () => {
    const fetch = instalarApiFalsa({ 'GET /auth/me': semSessao });
    renderizarApp('/redefinir-senha#token=curto');

    expect(await screen.findByText('Link inválido ou expirado')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
    await waitFor(() => expect(chamadas(fetch, 'POST /auth/senha/redefinir')).toBe(0));
  });
});

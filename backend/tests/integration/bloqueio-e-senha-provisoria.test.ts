/**
 * Etapa A de segurança: bloqueio de conta após senhas erradas seguidas e troca obrigatória
 * da senha provisória (criada ou redefinida pelo ADMIN, ou pelo seed).
 */
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { bancoDisponivel, limparBanco } from '../helpers/db.js';
import { criarCliente, criarUsuario, SENHA_TESTE } from '../helpers/fabrica.js';

const app = createApp();
const temBanco = await bancoDisponivel();
const APP = { 'X-Requested-With': 'BlindTrack' };
const LIMITE = env.LOGIN_BLOQUEIO_TENTATIVAS;

function login(email: string, senha: string) {
  return request(app).post('/api/v1/auth/login').send({ email, senha });
}

async function errarSenha(email: string, vezes: number): Promise<void> {
  for (let i = 0; i < vezes; i++) {
    await login(email, 'SenhaErrada999').expect(401);
  }
}

const estadoDaConta = (id: string) =>
  prisma.usuario.findUniqueOrThrow({
    where: { id },
    select: { tentativasLoginFalhas: true, bloqueadoAte: true, deveTrocarSenha: true },
  });

describe.runIf(temBanco)('Bloqueio de conta por senhas erradas', () => {
  beforeEach(async () => {
    await limparBanco();
  });

  it(`bloqueia após ${LIMITE} senhas erradas: recusa até a senha certa, com a mesma mensagem`, async () => {
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);

    const conta = await estadoDaConta(tecnico.id);
    expect(conta.tentativasLoginFalhas).toBe(0);
    expect(conta.bloqueadoAte?.getTime()).toBeGreaterThan(
      Date.now() + (env.LOGIN_BLOQUEIO_MINUTOS - 1) * 60_000,
    );

    const comSenhaCerta = await login(tecnico.email, SENHA_TESTE).expect(401);
    const emailInexistente = await login('ninguem@teste.example', SENHA_TESTE).expect(401);
    // Não revela que a conta existe nem que está bloqueada.
    expect(comSenhaCerta.body.error.message).toBe(emailInexistente.body.error.message);
    expect(comSenhaCerta.body.error.code).toBe(emailInexistente.body.error.code);
  });

  it('registra o bloqueio na auditoria, com IP e sem autor (ação do sistema)', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);

    const registro = await prisma.auditoria.findFirstOrThrow({ where: { entidadeId: tecnico.id } });
    expect(registro).toMatchObject({ entidade: 'Usuario', acao: 'ATUALIZAR', usuarioId: null });
    expect(registro.ip).toBeTruthy();
    expect(JSON.stringify(registro.dadosNovos)).toMatch(/tentativas de login/);
  });

  it('tentativas durante o bloqueio não o prolongam', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);
    const { bloqueadoAte } = await estadoDaConta(tecnico.id);

    await errarSenha(tecnico.email, LIMITE + 2);

    const depois = await estadoDaConta(tecnico.id);
    expect(depois.bloqueadoAte).toEqual(bloqueadoAte);
    expect(depois.tentativasLoginFalhas).toBe(0);
  });

  it('o bloqueio expira sozinho; o login seguinte zera o contador', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);
    await prisma.usuario.update({
      where: { id: tecnico.id },
      data: { bloqueadoAte: new Date(Date.now() - 1000), tentativasLoginFalhas: 2 },
    });

    await login(tecnico.email, SENHA_TESTE).expect(200);
    expect(await estadoDaConta(tecnico.id)).toMatchObject({ tentativasLoginFalhas: 0, bloqueadoAte: null });
  });

  it('um login certo zera a contagem: falhas só contam se forem seguidas', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE - 1);
    await login(tecnico.email, SENHA_TESTE).expect(200);
    await errarSenha(tecnico.email, LIMITE - 1);

    await login(tecnico.email, SENHA_TESTE).expect(200);
    expect((await estadoDaConta(tecnico.id)).bloqueadoAte).toBeNull();
  });

  it('usuário inativo não acumula tentativas', async () => {
    const inativo = await criarUsuario('TECNICO', { ativo: false });
    await errarSenha(inativo.email, LIMITE + 1);
    expect(await estadoDaConta(inativo.id)).toMatchObject({ tentativasLoginFalhas: 0, bloqueadoAte: null });
  });

  it('ADMIN desbloqueia a conta (auditado); outros perfis não podem', async () => {
    const admin = await criarUsuario('ADMIN');
    const gestor = await criarUsuario('GESTOR');
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);

    await request(app).post(`/api/v1/usuarios/${tecnico.id}/desbloquear`).set(gestor.auth).expect(403);

    const resposta = await request(app)
      .post(`/api/v1/usuarios/${tecnico.id}/desbloquear`)
      .set(admin.auth)
      .expect(200);
    expect(resposta.body.data.bloqueadoAte).toBeNull();
    await login(tecnico.email, SENHA_TESTE).expect(200);

    const registro = await prisma.auditoria.findFirstOrThrow({
      where: { entidadeId: tecnico.id, usuarioId: admin.id },
    });
    expect(JSON.stringify(registro.dadosNovos)).toMatch(/desbloqueadoManualmente/);
  });

  it('desbloquear conta que não está bloqueada é idempotente (sem auditoria)', async () => {
    const admin = await criarUsuario('ADMIN');
    const tecnico = await criarUsuario('TECNICO');

    await request(app).post(`/api/v1/usuarios/${tecnico.id}/desbloquear`).set(admin.auth).expect(200);
    expect(await prisma.auditoria.count({ where: { entidadeId: tecnico.id } })).toBe(0);
  });

  it('a consulta do usuário mostra a situação da conta (bloqueio e senha provisória)', async () => {
    const admin = await criarUsuario('ADMIN');
    const tecnico = await criarUsuario('TECNICO', { deveTrocarSenha: true });
    await errarSenha(tecnico.email, LIMITE);

    const resposta = await request(app).get(`/api/v1/usuarios/${tecnico.id}`).set(admin.auth).expect(200);
    expect(resposta.body.data.deveTrocarSenha).toBe(true);
    expect(new Date(resposta.body.data.bloqueadoAte).getTime()).toBeGreaterThan(Date.now());
  });
});

describe.runIf(temBanco)('Senha provisória: troca obrigatória', () => {
  beforeEach(async () => {
    await limparBanco();
  });

  afterAll(async () => {
    await limparBanco();
    await prisma.$disconnect();
  });

  it('login devolve deveTrocarSenha; as demais rotas respondem 403 até a troca', async () => {
    const tecnico = await criarUsuario('TECNICO', { deveTrocarSenha: true });

    const entrada = await login(tecnico.email, SENHA_TESTE).expect(200);
    expect(entrada.body.data.usuario.deveTrocarSenha).toBe(true);

    const bloqueada = await request(app).get('/api/v1/ordens-servico').set(tecnico.auth).expect(403);
    expect(bloqueada.body.error.code).toBe('SENHA_TROCA_OBRIGATORIA');

    const eu = await request(app).get('/api/v1/auth/me').set(tecnico.auth).expect(200);
    expect(eu.body.data.deveTrocarSenha).toBe(true);
  });

  it('o portal do cliente também fica bloqueado até a troca', async () => {
    const cliente = await criarCliente();
    const usuario = await criarUsuario('CLIENTE', { clienteId: cliente.id, deveTrocarSenha: true });

    const resposta = await request(app).get('/api/v1/cliente/minhas-ordens').set(usuario.auth).expect(403);
    expect(resposta.body.error.code).toBe('SENHA_TROCA_OBRIGATORIA');
  });

  it('depois da troca, a conta é liberada e o navegador continua logado', async () => {
    const tecnico = await criarUsuario('TECNICO', { deveTrocarSenha: true });
    const navegador = request.agent(app);
    await navegador.post('/api/v1/auth/login').set(APP).send({ email: tecnico.email, senha: SENHA_TESTE });
    await new Promise((r) => setTimeout(r, 1100)); // "iat" tem precisão de segundos

    await navegador
      .patch('/api/v1/auth/senha')
      .set(APP)
      .send({ senhaAtual: SENHA_TESTE, novaSenha: 'MinhaSenhaNova2026' })
      .expect(204);

    const eu = await navegador.get('/api/v1/auth/me').expect(200);
    expect(eu.body.data.deveTrocarSenha).toBe(false);
    await navegador.get('/api/v1/ordens-servico').expect(200);
    expect((await estadoDaConta(tecnico.id)).deveTrocarSenha).toBe(false);
  });

  it('ADMIN redefinindo a senha de outro usuário: senha provisória e conta desbloqueada', async () => {
    const admin = await criarUsuario('ADMIN');
    const tecnico = await criarUsuario('TECNICO');
    await errarSenha(tecnico.email, LIMITE);

    await request(app)
      .patch(`/api/v1/usuarios/${tecnico.id}`)
      .set(admin.auth)
      .send({ senha: 'SenhaProvisoria2026' })
      .expect(200);

    expect(await estadoDaConta(tecnico.id)).toMatchObject({ deveTrocarSenha: true, bloqueadoAte: null });
    const entrada = await login(tecnico.email, 'SenhaProvisoria2026').expect(200);
    expect(entrada.body.data.usuario.deveTrocarSenha).toBe(true);
  });

  it('ADMIN redefinindo a PRÓPRIA senha não a torna provisória', async () => {
    const admin = await criarUsuario('ADMIN');

    await request(app)
      .patch(`/api/v1/usuarios/${admin.id}`)
      .set(admin.auth)
      .send({ senha: 'MinhaPropriaSenha2026' })
      .expect(200);

    expect((await estadoDaConta(admin.id)).deveTrocarSenha).toBe(false);
  });
});

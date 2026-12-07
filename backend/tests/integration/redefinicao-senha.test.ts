/**
 * "Esqueci a senha": pedido por e-mail e redefinição com link de uso único.
 * Os e-mails vão para a caixa de saída em memória (NODE_ENV=test).
 */
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { caixaDeSaidaTeste } from '../../src/services/email.service.js';
import { aguardarTarefasEmSegundoPlano } from '../../src/utils/segundo-plano.js';
import { bancoDisponivel, limparBanco } from '../helpers/db.js';
import { criarUsuario, SENHA_TESTE } from '../helpers/fabrica.js';

const app = createApp();
const temBanco = await bancoDisponivel();
const NOVA_SENHA = 'SenhaRecuperada2027';

async function pedirLink(email: string) {
  const resposta = await request(app).post('/api/v1/auth/senha/esqueci').send({ email }).expect(202);
  await aguardarTarefasEmSegundoPlano();
  return resposta;
}

function tokenDoUltimoEmail(): string {
  const email = caixaDeSaidaTeste.at(-1);
  const token = /#token=([A-Za-z0-9_-]{43})/.exec(email?.texto ?? '')?.[1];
  if (!token) throw new Error('Nenhum link de redefinição na caixa de saída');
  return token;
}

const redefinir = (token: string, novaSenha = NOVA_SENHA) =>
  request(app).post('/api/v1/auth/senha/redefinir').send({ token, novaSenha });

const login = (email: string, senha: string) =>
  request(app).post('/api/v1/auth/login').send({ email, senha });

describe.runIf(temBanco)('Esqueci a senha', () => {
  beforeEach(async () => {
    await limparBanco();
    caixaDeSaidaTeste.length = 0;
  });

  afterAll(async () => {
    await limparBanco();
    await prisma.$disconnect();
  });

  it('envia um link de uso único; o banco guarda só o hash do token', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await pedirLink(tecnico.email);

    expect(caixaDeSaidaTeste).toHaveLength(1);
    const [email] = caixaDeSaidaTeste;
    expect(email?.para).toBe(tecnico.email);
    expect(email?.texto).toContain(`${env.APP_URL}/redefinir-senha#token=`);
    expect(email?.html).toContain('Criar nova senha');

    const token = tokenDoUltimoEmail();
    const registro = await prisma.tokenRedefinicaoSenha.findFirstOrThrow({
      where: { usuarioId: tecnico.id },
    });
    expect(registro.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(registro.tokenHash).not.toContain(token);
    expect(registro.expiraEm.getTime()).toBeGreaterThan(
      Date.now() + (env.REDEFINICAO_SENHA_MINUTOS - 1) * 60_000,
    );
  });

  it('e-mail inexistente ou conta inativa: mesma resposta, nenhum e-mail', async () => {
    const inativo = await criarUsuario('TECNICO', { ativo: false });
    const ativo = await criarUsuario('GESTOR');

    const existente = await pedirLink(ativo.email);
    caixaDeSaidaTeste.length = 0;
    const inexistente = await pedirLink('ninguem@teste.example');
    const desativado = await pedirLink(inativo.email);

    expect(inexistente.body).toEqual(existente.body);
    expect(desativado.body).toEqual(existente.body);
    expect(caixaDeSaidaTeste).toHaveLength(0);
    expect(await prisma.tokenRedefinicaoSenha.count({ where: { usuarioId: inativo.id } })).toBe(0);
  });

  it('redefine a senha: a antiga deixa de valer, sessões caem e o dono é avisado', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await request(app).get('/api/v1/auth/me').set(tecnico.auth).expect(200);
    await new Promise((r) => setTimeout(r, 1100)); // "iat" tem precisão de segundos

    await pedirLink(tecnico.email);
    await redefinir(tokenDoUltimoEmail()).expect(204);
    await aguardarTarefasEmSegundoPlano();

    await login(tecnico.email, SENHA_TESTE).expect(401);
    await login(tecnico.email, NOVA_SENHA).expect(200);
    await request(app).get('/api/v1/auth/me').set(tecnico.auth).expect(401);

    const aviso = caixaDeSaidaTeste.at(-1);
    expect(aviso?.assunto).toMatch(/senha .* foi alterada/i);
    expect(aviso?.texto).not.toMatch(/#token=/);

    const auditoria = await prisma.auditoria.findFirstOrThrow({ where: { entidadeId: tecnico.id } });
    expect(auditoria).toMatchObject({ usuarioId: null, acao: 'ATUALIZAR' });
    expect(auditoria.ip).toBeTruthy();
    expect(JSON.stringify(auditoria.dadosNovos)).toMatch(/senhaRedefinidaPorEmail/);
    expect(JSON.stringify(auditoria.dadosNovos)).not.toMatch(/\$2[aby]\$|SenhaRecuperada/);
  });

  it('o link vale uma vez só', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await pedirLink(tecnico.email);
    const token = tokenDoUltimoEmail();

    await redefinir(token).expect(204);
    const segunda = await redefinir(token, 'OutraSenha2028').expect(422);
    expect(segunda.body.error.code).toBe('LINK_REDEFINICAO_INVALIDO');
    await login(tecnico.email, NOVA_SENHA).expect(200);
  });

  it('duas requisições simultâneas com o mesmo link: só uma vence', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await pedirLink(tecnico.email);
    const token = tokenDoUltimoEmail();

    const respostas = await Promise.all([
      redefinir(token, 'PrimeiraSenha2027'),
      redefinir(token, 'SegundaSenha2027'),
    ]);
    expect(respostas.map((r) => r.status).sort()).toEqual([204, 422]);
  });

  it('link expirado é recusado', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await pedirLink(tecnico.email);
    await prisma.tokenRedefinicaoSenha.updateMany({
      where: { usuarioId: tecnico.id },
      data: { expiraEm: new Date(Date.now() - 1000) },
    });

    const resposta = await redefinir(tokenDoUltimoEmail()).expect(422);
    expect(resposta.body.error.code).toBe('LINK_REDEFINICAO_INVALIDO');
    await login(tecnico.email, SENHA_TESTE).expect(200);
  });

  it('um pedido novo invalida o link anterior', async () => {
    const tecnico = await criarUsuario('TECNICO');
    await pedirLink(tecnico.email);
    const antigo = tokenDoUltimoEmail();
    await pedirLink(tecnico.email);
    const novo = tokenDoUltimoEmail();

    await redefinir(antigo).expect(422);
    await redefinir(novo).expect(204);
  });

  it('no máximo 3 e-mails por conta por hora (evita lotar a caixa de alguém)', async () => {
    const tecnico = await criarUsuario('TECNICO');
    for (let i = 0; i < 5; i++) await pedirLink(tecnico.email);
    expect(caixaDeSaidaTeste).toHaveLength(3);
  });

  it('quem prova ter o e-mail sai do bloqueio e da senha provisória', async () => {
    const tecnico = await criarUsuario('TECNICO', { deveTrocarSenha: true });
    for (let i = 0; i < env.LOGIN_BLOQUEIO_TENTATIVAS; i++) {
      await login(tecnico.email, 'SenhaErrada999').expect(401);
    }
    await login(tecnico.email, SENHA_TESTE).expect(401); // bloqueada

    await pedirLink(tecnico.email);
    await redefinir(tokenDoUltimoEmail()).expect(204);

    const entrada = await login(tecnico.email, NOVA_SENHA).expect(200);
    expect(entrada.body.data.usuario.deveTrocarSenha).toBe(false);
  });

  it('valida o formato do token e a política de senha antes de consultar o banco', async () => {
    await redefinir('curto').expect(400);
    await redefinir('a'.repeat(43), 'fraca').expect(400);
    // Formato válido, mas inexistente:
    const resposta = await redefinir('b'.repeat(43)).expect(422);
    expect(resposta.body.error.code).toBe('LINK_REDEFINICAO_INVALIDO');
  });
});

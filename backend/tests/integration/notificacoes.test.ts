/**
 * Avisos por e-mail (E2): cliente quando o status da OS muda; responsável quando recebe
 * uma etapa. Os e-mails vão para a caixa de saída em memória (NODE_ENV=test).
 */
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { caixaDeSaidaTeste } from '../../src/services/email.service.js';
import { avisoParaCliente } from '../../src/services/notificacao.service.js';
import { aguardarTarefasEmSegundoPlano } from '../../src/utils/segundo-plano.js';
import { bancoDisponivel, limparBanco } from '../helpers/db.js';
import {
  criarCliente,
  criarModelosPadrao,
  criarUsuario,
  criarVeiculo,
  MODELOS_PADRAO,
  type UsuarioTeste,
} from '../helpers/fabrica.js';

const app = createApp();
const temBanco = await bancoDisponivel();
const EMAIL_CLIENTE = 'cliente@teste.example';

describe('avisoParaCliente (qual e-mail cada transição gera)', () => {
  it.each([
    ['ABERTA', 'EM_ANDAMENTO', 'INICIADA'],
    ['SUSPENSA', 'EM_ANDAMENTO', 'RETOMADA'],
    ['SUSPENSA', 'ABERTA', 'RETOMADA'],
    ['PRONTA_PARA_ENTREGA', 'EM_ANDAMENTO', 'VOLTOU_PARA_ANDAMENTO'],
    ['EM_ANDAMENTO', 'SUSPENSA', 'SUSPENSA'],
    ['EM_ANDAMENTO', 'PRONTA_PARA_ENTREGA', 'PRONTA_PARA_ENTREGA'],
    ['PRONTA_PARA_ENTREGA', 'ENTREGUE', 'ENTREGUE'],
    ['EM_ANDAMENTO', 'CANCELADA', 'CANCELADA'],
    ['EM_ANDAMENTO', 'EM_ANDAMENTO', null],
  ] as const)('%s → %s: %s', (anterior, novo, esperado) => {
    expect(avisoParaCliente(anterior, novo)).toBe(esperado);
  });
});

describe.runIf(temBanco)('Notificações por e-mail', () => {
  let gestor: UsuarioTeste;
  let tecnico: UsuarioTeste;
  let clienteId: string;
  let ordemId: string;
  let numero: string;
  let etapas: Record<string, string>;

  const emailsPara = (para: string) => caixaDeSaidaTeste.filter((e) => e.para === para);
  const etapa = (codigo: string) => {
    const id = etapas[codigo];
    if (!id) throw new Error(`Etapa ${codigo} não encontrada`);
    return id;
  };
  const atribuir = (codigo: string, responsavelId: string, autor = gestor) =>
    request(app)
      .patch(`/api/v1/etapas/${etapa(codigo)}/responsavel`)
      .set(autor.auth)
      .send({ responsavelId })
      .expect(200);
  const acaoEtapa = (codigo: string, corpo: Record<string, unknown>, autor = tecnico) =>
    request(app)
      .patch(`/api/v1/etapas/${etapa(codigo)}/status`)
      .set(autor.auth)
      .send(corpo)
      .expect(200);
  const acaoOrdem = (acao: string, justificativa: string) =>
    request(app)
      .patch(`/api/v1/ordens-servico/${ordemId}/status`)
      .set(gestor.auth)
      .send({ acao, justificativa })
      .expect(200);

  beforeEach(async () => {
    await limparBanco();
    await criarModelosPadrao();
    gestor = await criarUsuario('GESTOR');
    tecnico = await criarUsuario('TECNICO');
    const atendimento = await criarUsuario('ATENDIMENTO');
    clienteId = (await criarCliente()).id;
    const veiculoId = (await criarVeiculo(clienteId)).id;
    const resposta = await request(app)
      .post('/api/v1/ordens-servico')
      .set(atendimento.auth)
      .send({ clienteId, veiculoId, previsaoEntrega: new Date(Date.now() + 30 * 86_400_000).toISOString() })
      .expect(201);
    ordemId = resposta.body.data.id;
    numero = resposta.body.data.numero;
    const lista = await prisma.etapaProcesso.findMany({ where: { ordemServicoId: ordemId } });
    etapas = Object.fromEntries(lista.map((e) => [e.codigo, e.id]));
    caixaDeSaidaTeste.length = 0;
  });

  afterAll(async () => {
    await aguardarTarefasEmSegundoPlano();
    await limparBanco();
    await prisma.$disconnect();
  });

  it('o técnico recebe um e-mail ao ser escolhido responsável; repetir a mesma escolha não reenvia', async () => {
    await atribuir('RECEPCAO', tecnico.id);
    await aguardarTarefasEmSegundoPlano();

    const [email, ...outros] = emailsPara(tecnico.email);
    expect(outros).toHaveLength(0);
    expect(email?.assunto).toBe(`Nova etapa para você: Recepção (${numero})`);
    expect(email?.texto).toContain(`${env.APP_URL}/painel/ordens/${ordemId}`);
    expect(email?.texto).toContain('TST1A23');
    expect(emailsPara(EMAIL_CLIENTE)).toHaveLength(0); // atribuir não muda o status da OS

    await atribuir('RECEPCAO', tecnico.id);
    await aguardarTarefasEmSegundoPlano();
    expect(emailsPara(tecnico.email)).toHaveLength(1);
  });

  it('quem atribui a etapa a si mesmo não recebe e-mail', async () => {
    await atribuir('RECEPCAO', gestor.id);
    await aguardarTarefasEmSegundoPlano();
    expect(caixaDeSaidaTeste).toHaveLength(0);
  });

  it('o cliente é avisado quando a blindagem começa, sem dados internos e sem link se não tem portal', async () => {
    await atribuir('RECEPCAO', tecnico.id);
    await acaoEtapa('RECEPCAO', { acao: 'INICIAR' });
    await aguardarTarefasEmSegundoPlano();

    const [email, ...outros] = emailsPara(EMAIL_CLIENTE);
    expect(outros).toHaveLength(0);
    expect(email?.assunto).toBe(`A blindagem do seu veículo começou (${numero})`);
    expect(email?.texto).toContain('Marca Modelo');
    expect(email?.texto).not.toContain('Usuário TECNICO'); // nome da equipe não vai ao cliente
    expect(email?.texto).not.toContain('/portal');

    // Mudanças de etapa que não mudam o status da OS não geram e-mail.
    await acaoEtapa('RECEPCAO', { acao: 'CONCLUIR' });
    await aguardarTarefasEmSegundoPlano();
    expect(emailsPara(EMAIL_CLIENTE)).toHaveLength(1);
  });

  it('suspender e retomar avisam o cliente, sem a justificativa interna; com portal, vai o link', async () => {
    await criarUsuario('CLIENTE', { clienteId });
    await atribuir('RECEPCAO', tecnico.id);
    await acaoEtapa('RECEPCAO', { acao: 'INICIAR' });
    await acaoOrdem('SUSPENDER', 'Fornecedor atrasou a manta (interno)');
    await acaoOrdem('RETOMAR', 'Manta recebida do fornecedor');
    await aguardarTarefasEmSegundoPlano();

    const assuntos = emailsPara(EMAIL_CLIENTE).map((e) => e.assunto);
    expect(assuntos).toEqual([
      `A blindagem do seu veículo começou (${numero})`,
      `A blindagem do seu veículo está temporariamente suspensa (${numero})`,
      `A blindagem do seu veículo foi retomada (${numero})`,
    ]);
    const suspensa = emailsPara(EMAIL_CLIENTE)[1];
    expect(suspensa?.texto).not.toContain('Fornecedor atrasou');
    expect(suspensa?.html).not.toContain('Fornecedor atrasou');
    expect(suspensa?.texto).toContain(`${env.APP_URL}/portal/ordens/${ordemId}`);
  });

  it('"pronta para entrega" e cancelamento geram o aviso certo', async () => {
    for (const [codigo] of MODELOS_PADRAO) {
      if (codigo === 'ENTREGA') break;
      if (codigo === 'TROCA_VIDROS') {
        await acaoEtapa(codigo, { acao: 'DISPENSAR', justificativa: 'Cliente manteve os vidros' }, gestor);
        continue;
      }
      await atribuir(codigo, tecnico.id);
      await acaoEtapa(codigo, { acao: 'INICIAR' });
      await acaoEtapa(codigo, { acao: 'CONCLUIR' });
    }
    await aguardarTarefasEmSegundoPlano();
    const pronta = emailsPara(EMAIL_CLIENTE).at(-1);
    expect(pronta?.assunto).toBe(`Seu veículo está pronto para entrega! (${numero})`);
    expect(pronta?.texto).toContain('combinar a retirada');

    await acaoOrdem('CANCELAR', 'Cliente desistiu do serviço');
    await aguardarTarefasEmSegundoPlano();
    expect(emailsPara(EMAIL_CLIENTE).at(-1)?.assunto).toBe(`Ordem de serviço cancelada (${numero})`);
    expect(emailsPara(EMAIL_CLIENTE).map((e) => e.assunto)).toHaveLength(3); // começou, pronta, cancelada
  });

  it('o HTML escapa os dados variáveis', async () => {
    await prisma.etapaProcesso.update({
      where: { id: etapa('RECEPCAO') },
      data: { nome: '<b>Recepção</b>' },
    });
    await atribuir('RECEPCAO', tecnico.id);
    await aguardarTarefasEmSegundoPlano();
    const html = emailsPara(tecnico.email)[0]?.html ?? '';
    expect(html).toContain('&lt;b&gt;Recepção&lt;/b&gt;');
    expect(html).not.toContain('<b>Recepção</b>');
  });
});

/**
 * Avisos automáticos por e-mail (E2):
 * - CLIENTE: quando o status da OS muda (começou, suspensa, retomada, pronta para entrega,
 *   entregue, cancelada). Vai para o e-mail de contato do cadastro do cliente.
 * - RESPONSÁVEL: quando uma etapa é atribuída a ele (exceto se ele mesmo se atribuiu).
 *
 * Sempre DEPOIS do commit e em segundo plano: falha de e-mail nunca desfaz nem atrasa a
 * operação. Os dados são relidos do banco no momento do envio. NOTIFICACOES_EMAIL=false
 * desliga tudo.
 */
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import type { StatusOrdemServico } from '../generated/prisma/client.js';
import { executarEmSegundoPlano } from '../utils/segundo-plano.js';
import { emailEtapaAtribuida, emailStatusOrdemCliente, type StatusAvisoCliente } from './email-modelos.js';
import { enviarEmail } from './email.service.js';

/** Qual aviso a transição merece; null = não avisa (ex.: nada mudou para o cliente). */
export function avisoParaCliente(
  anterior: StatusOrdemServico,
  novo: StatusOrdemServico,
): StatusAvisoCliente | null {
  if (anterior === novo) return null;
  switch (novo) {
    case 'EM_ANDAMENTO':
      if (anterior === 'ABERTA') return 'INICIADA';
      if (anterior === 'SUSPENSA') return 'RETOMADA';
      return 'VOLTOU_PARA_ANDAMENTO';
    case 'ABERTA':
      // Retomar uma OS que nunca começou: para o cliente, é a retomada.
      return anterior === 'SUSPENSA' ? 'RETOMADA' : null;
    case 'SUSPENSA':
    case 'PRONTA_PARA_ENTREGA':
    case 'ENTREGUE':
    case 'CANCELADA':
      return novo;
  }
}

function link(caminho: string): string {
  return new URL(caminho, env.APP_URL).toString();
}

export function notificarClienteStatusOrdem(
  ordemServicoId: string,
  anterior: StatusOrdemServico,
  novo: StatusOrdemServico,
): void {
  const aviso = avisoParaCliente(anterior, novo);
  if (!env.NOTIFICACOES_EMAIL || !aviso) return;

  executarEmSegundoPlano('aviso de status da OS ao cliente', async () => {
    const ordem = await prisma.ordemServico.findUniqueOrThrow({
      where: { id: ordemServicoId },
      select: {
        numero: true,
        veiculo: { select: { marca: true, modelo: true } },
        cliente: {
          select: { nome: true, email: true, usuarioPortal: { select: { ativo: true } } },
        },
      },
    });
    const temPortal = ordem.cliente.usuarioPortal?.ativo === true;
    await enviarEmail(
      emailStatusOrdemCliente({
        para: ordem.cliente.email,
        nome: ordem.cliente.nome,
        aviso,
        numero: ordem.numero,
        veiculo: `${ordem.veiculo.marca} ${ordem.veiculo.modelo}`,
        link: temPortal ? link(`/portal/ordens/${ordemServicoId}`) : null,
      }),
    );
  });
}

export function notificarEtapaAtribuida(etapaId: string, responsavelId: string, autorId: string): void {
  // Quem atribuiu a si mesmo já sabe.
  if (!env.NOTIFICACOES_EMAIL || responsavelId === autorId) return;

  executarEmSegundoPlano('aviso de etapa atribuída', async () => {
    const etapa = await prisma.etapaProcesso.findUniqueOrThrow({
      where: { id: etapaId },
      select: {
        nome: true,
        previsaoConclusao: true,
        responsavel: { select: { id: true, nome: true, email: true, ativo: true } },
        ordemServico: {
          select: { id: true, numero: true, veiculo: { select: { marca: true, modelo: true, placa: true } } },
        },
      },
    });
    // Outra atribuição pode ter acontecido no meio tempo: só avisa quem ainda é o responsável.
    const responsavel = etapa.responsavel;
    if (!responsavel || responsavel.id !== responsavelId || !responsavel.ativo) return;
    const { ordemServico: ordem } = etapa;
    await enviarEmail(
      emailEtapaAtribuida({
        para: responsavel.email,
        nome: responsavel.nome,
        etapa: etapa.nome,
        numero: ordem.numero,
        veiculo: `${ordem.veiculo.marca} ${ordem.veiculo.modelo} · ${ordem.veiculo.placa}`,
        previsao: etapa.previsaoConclusao,
        link: link(`/painel/ordens/${ordem.id}`),
      }),
    );
  });
}

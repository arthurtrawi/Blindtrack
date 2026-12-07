/**
 * Cabeçalho único do veículo no portal: o carro, o status em destaque (uma vez só) e o
 * progresso da blindagem, num só cartão. A cor da barra acompanha a cor do status, para as
 * duas informações "conversarem". A placa vem mascarada; o cliente pode mostrá-la.
 */
import { AlarmClock, CalendarCheck, Clock, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { AtrasoBadge, StatusOsBadge } from '@/components/status/StatusOsBadge';
import { Alerta } from '@/components/ui/Alerta';
import type { OrdemPortalDetalhe } from '@/types/portal';
import { formatarData, formatarDataHora, formatarPlaca, mascararPlaca } from '@/utils/formatacao';
import { calcularProgresso, indiceEtapaAtual } from '@/utils/progresso';
import { COR_SOLIDA_TOM, STATUS_OS } from '@/utils/status';

export function ResumoBlindagem({ ordem }: { ordem: OrdemPortalDetalhe }) {
  const [placaVisivel, setPlacaVisivel] = useState(false);
  const { veiculo } = ordem;
  const etapas = [...ordem.etapas].sort((a, b) => a.ordem - b.ordem);
  const progresso = calcularProgresso(etapas);
  const atual = etapas[indiceEtapaAtual(etapas)];
  const ultimaAtualizacao = ordem.linhaDoTempo.reduce<string | null>(
    (maisRecente, item) => (!maisRecente || item.data > maisRecente ? item.data : maisRecente),
    null,
  );
  const entregue = ordem.status === 'ENTREGUE';
  const atrasada = ordem.atrasada && !entregue;

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Veículo e status */}
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 md:p-6">
        <div className="min-w-0 space-y-1">
          <h2 id="titulo-ordem" className="text-xl font-semibold text-marinho-900 md:text-2xl">
            {veiculo.marca} {veiculo.modelo}{' '}
            <span className="font-normal text-slate-600">{veiculo.anoModelo}</span>
          </h2>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            <span>{veiculo.cor}</span>
            <span aria-hidden="true">·</span>
            <span>
              Placa{' '}
              <span className="font-mono text-slate-900">
                {placaVisivel ? formatarPlaca(veiculo.placa) : mascararPlaca(veiculo.placa)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setPlacaVisivel((v) => !v)}
              aria-pressed={placaVisivel}
              aria-label={placaVisivel ? 'Ocultar placa' : 'Mostrar placa'}
              className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              {placaVisivel ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
            <span aria-hidden="true">·</span>
            <span>
              OS <span className="font-mono text-slate-900">{ordem.numero}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Entrada em {formatarData(ordem.dataEntrada)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusOsBadge status={ordem.status} tamanho="grande" />
          {atrasada && <AtrasoBadge tamanho="grande" />}
        </div>
      </div>

      {/* Progresso */}
      <div className="space-y-4 border-t border-slate-100 p-4 md:p-6">
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="text-sm text-slate-700">
              {entregue ? 'Blindagem concluída' : atual ? `Etapa atual: ${atual.nome}` : 'Aguardando entrega'}
            </p>
            <p className="text-2xl font-semibold text-marinho-900 tabular-nums">{progresso.percentual}%</p>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso da blindagem"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresso.percentual}
            aria-valuetext={`${progresso.percentual}% — ${progresso.concluidas} de ${progresso.aplicaveis} etapas concluídas`}
            className="h-3 overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${COR_SOLIDA_TOM[STATUS_OS[ordem.status].tom]}`}
              style={{ width: `${progresso.percentual}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {progresso.concluidas} de {progresso.aplicaveis} etapas concluídas
          </p>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="flex items-center gap-2 text-slate-600">
              <CalendarCheck className="size-4 text-slate-500" aria-hidden="true" />
              {entregue ? 'Entregue em' : 'Previsão de entrega'}
            </dt>
            <dd className={`pl-6 font-medium tabular-nums ${atrasada ? 'text-red-800' : ''}`}>
              {formatarData(entregue ? ordem.dataEntrega : ordem.previsaoEntrega)}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-slate-600">
              <Clock className="size-4 text-slate-500" aria-hidden="true" />
              Última atualização
            </dt>
            <dd className="pl-6 font-medium tabular-nums">{formatarDataHora(ultimaAtualizacao)}</dd>
          </div>
        </dl>

        {atrasada && (
          <Alerta tom="erro" papel="nenhum" icone={AlarmClock}>
            <p>
              A previsão de entrega foi ultrapassada. Nossa equipe está trabalhando para concluir o serviço o
              quanto antes.
            </p>
          </Alerta>
        )}
      </div>
    </div>
  );
}

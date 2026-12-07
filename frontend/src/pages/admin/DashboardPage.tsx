/**
 * Dashboard do painel: indicadores REAIS de GET /dashboard/indicadores e as OS atrasadas
 * (GET /ordens-servico?atrasada=true). O gráfico de OS por status usa os mesmos números;
 * sem dados, mostra estado vazio (nunca valores de exemplo).
 */
import {
  AlarmClock,
  CalendarClock,
  ClipboardList,
  Loader,
  MessageSquareWarning,
  PackageCheck,
  PauseCircle,
  TimerOff,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusOsBadge } from '@/components/status/StatusOsBadge';
import { Alerta } from '@/components/ui/Alerta';
import { Card } from '@/components/ui/Card';
import { ErroCarregamento, Vazio } from '@/components/ui/EstadoCarregamento';
import { EsqueletoIndicadores, EsqueletoLista } from '@/components/ui/Esqueleto';
import { useApi } from '@/hooks/useApi';
import { indicadores as carregarIndicadores } from '@/services/dashboard.service';
import { listar as listarOrdens } from '@/services/ordemServico.service';
import type { StatusOrdemServico } from '@/types/ordemServico';
import { formatarData, formatarDataHora, plural } from '@/utils/formatacao';
import { COR_SOLIDA_TOM, STATUS_OS } from '@/utils/status';

interface IndicadorProps {
  rotulo: string;
  valor: number;
  icone: LucideIcon;
  /** Link para a lista filtrada, quando existir filtro correspondente na API. */
  para?: string;
  /** Só nos cartões de "Precisa de atenção": a cor aparece quando há algo a resolver. */
  gravidade?: 'critico' | 'alerta';
}

const ESTILO_GRAVIDADE = {
  critico: { cartao: 'border-red-200 bg-red-50', numero: 'text-red-800', icone: 'text-red-700' },
  alerta: { cartao: 'border-amber-300 bg-amber-50', numero: 'text-amber-900', icone: 'text-amber-700' },
} as const;

function Indicador({ rotulo, valor, icone: Icone, para, gravidade }: IndicadorProps) {
  const estilo = gravidade && valor > 0 ? ESTILO_GRAVIDADE[gravidade] : null;
  const conteudo = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">{rotulo}</p>
        <Icone className={`size-5 shrink-0 ${estilo?.icone ?? 'text-slate-400'}`} aria-hidden="true" />
      </div>
      <p
        className={`mt-2 font-semibold tabular-nums ${gravidade ? 'text-3xl' : 'text-2xl'} ${
          estilo?.numero ?? 'text-marinho-900'
        }`}
      >
        {valor}
      </p>
    </>
  );
  const classe = `block rounded-lg border p-4 shadow-sm ${estilo?.cartao ?? 'border-slate-200 bg-white'}`;
  return para ? (
    <Link to={para} className={`${classe} transition-colors hover:border-blue-300`}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

function TituloSecao({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="text-sm font-semibold tracking-wide text-slate-700 uppercase">
      {children}
    </h2>
  );
}

const ORDEM_STATUS: StatusOrdemServico[] = [
  'ABERTA',
  'EM_ANDAMENTO',
  'SUSPENSA',
  'PRONTA_PARA_ENTREGA',
  'ENTREGUE',
  'CANCELADA',
];

function GraficoPorStatus({ porStatus }: { porStatus: Record<StatusOrdemServico, number> }) {
  const maximo = Math.max(...Object.values(porStatus));
  if (maximo === 0) return <Vazio titulo="Ainda não há ordens de serviço" />;
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Quantidade de ordens de serviço por status</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Status</th>
          <th scope="col">Quantidade</th>
        </tr>
      </thead>
      <tbody>
        {ORDEM_STATUS.map((status) => (
          <tr key={status}>
            <th scope="row" className="w-36 py-1.5 pr-3 text-left font-normal text-slate-700 sm:w-44">
              <Link to={`/painel/ordens?status=${status}`} className="hover:underline">
                {STATUS_OS[status].rotulo}
              </Link>
            </th>
            <td className="py-1.5">
              <div className="flex items-center gap-2">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${COR_SOLIDA_TOM[STATUS_OS[status].tom]}`}
                    style={{ width: `${(porStatus[status] / maximo) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right tabular-nums">{porStatus[status]}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DashboardPage() {
  const indicadores = useApi((signal) => carregarIndicadores(signal), []);
  const atrasadas = useApi(
    (signal) =>
      listarOrdens({ atrasada: true, pageSize: 5, ordenarPor: 'previsaoEntrega', direcao: 'asc' }, signal),
    [],
  );
  const dados = indicadores.estado.dados;

  return (
    <>
      <PageHeader
        titulo="Dashboard"
        descricao={dados ? `Atualizado em ${formatarDataHora(dados.geradoEm)}` : 'Visão geral da operação'}
      />

      {indicadores.estado.status === 'carregando' && !dados && (
        <EsqueletoIndicadores texto="Carregando indicadores..." />
      )}
      {indicadores.estado.status === 'erro' && (
        <ErroCarregamento erro={indicadores.estado.erro} aoTentarNovamente={indicadores.recarregar} />
      )}

      {dados && (
        <>
          <section aria-labelledby="titulo-atencao" className="space-y-3">
            <TituloSecao id="titulo-atencao">Precisa de atenção</TituloSecao>
            {dados.ordensAtrasadas +
              dados.etapasAtrasadas +
              dados.ocorrenciasAtivas +
              dados.porStatus.SUSPENSA ===
            0 ? (
              <Alerta tom="sucesso" papel="nenhum">
                <p>Tudo em dia: nenhuma ordem ou etapa atrasada, ocorrência aberta ou OS suspensa.</p>
              </Alerta>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
                <Indicador
                  rotulo="Ordens atrasadas"
                  valor={dados.ordensAtrasadas}
                  icone={AlarmClock}
                  gravidade="critico"
                  para="/painel/ordens?atrasada=true"
                />
                <Indicador
                  rotulo="Etapas atrasadas"
                  valor={dados.etapasAtrasadas}
                  icone={TimerOff}
                  gravidade="critico"
                />
                <Indicador
                  rotulo="Ocorrências ativas"
                  valor={dados.ocorrenciasAtivas}
                  icone={MessageSquareWarning}
                  gravidade="alerta"
                />
                <Indicador
                  rotulo="Suspensas"
                  valor={dados.porStatus.SUSPENSA}
                  icone={PauseCircle}
                  gravidade="alerta"
                  para="/painel/ordens?status=SUSPENSA"
                />
              </div>
            )}
          </section>

          <section aria-labelledby="titulo-visao-geral" className="space-y-3">
            <TituloSecao id="titulo-visao-geral">Visão geral</TituloSecao>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
              <Indicador
                rotulo="Ordens ativas"
                valor={dados.ordensAtivas}
                icone={ClipboardList}
                para="/painel/ordens"
              />
              <Indicador
                rotulo="Em andamento"
                valor={dados.porStatus.EM_ANDAMENTO}
                icone={Loader}
                para="/painel/ordens?status=EM_ANDAMENTO"
              />
              <Indicador
                rotulo="Prontas para entrega"
                valor={dados.porStatus.PRONTA_PARA_ENTREGA}
                icone={PackageCheck}
                para="/painel/ordens?status=PRONTA_PARA_ENTREGA"
              />
              <Indicador
                rotulo="Entregas nos próximos 7 dias"
                valor={dados.entregasProximos7Dias}
                icone={CalendarClock}
              />
              <Indicador rotulo="Etapas em curso" valor={dados.etapasEmCurso} icone={Loader} />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card titulo="Ordens por status">
              <GraficoPorStatus porStatus={dados.porStatus} />
            </Card>

            <Card
              titulo="Atrasadas há mais tempo"
              acoes={
                <Link
                  to="/painel/ordens?atrasada=true"
                  className="text-sm font-medium text-blue-700 hover:underline"
                >
                  Ver todas
                </Link>
              }
            >
              {atrasadas.estado.status === 'erro' && (
                <ErroCarregamento erro={atrasadas.estado.erro} aoTentarNovamente={atrasadas.recarregar} />
              )}
              {atrasadas.estado.status === 'carregando' && !atrasadas.estado.dados && (
                <EsqueletoLista texto="Carregando..." linhas={3} />
              )}
              {atrasadas.estado.dados &&
                (atrasadas.estado.dados.data.length === 0 ? (
                  <Vazio titulo="Nenhuma ordem atrasada" />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {atrasadas.estado.dados.data.map((ordem) => (
                      <li key={ordem.id}>
                        <Link
                          to={`/painel/ordens/${ordem.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-medium text-slate-900">{ordem.numero}</p>
                            <p className="truncate text-xs text-slate-600">
                              {ordem.cliente.nome} · {ordem.veiculo.placa}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <StatusOsBadge status={ordem.status} />
                            <span className="font-medium text-red-800">
                              {plural(ordem.prazo.diasAtraso, 'dia')} · prev.{' '}
                              {formatarData(ordem.previsaoEntrega)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ))}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

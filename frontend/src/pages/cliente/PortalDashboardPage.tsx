/**
 * Portal do cliente: veículos (um por OS), progresso, linha do tempo da blindagem,
 * ocorrências, documentos e atualizações. SOMENTE LEITURA: não há nenhum controle de edição.
 * O isolamento entre clientes é garantido pelo backend (OS de outro cliente → 404).
 */
import { Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { DocumentosPortal } from '@/components/dashboard/DocumentosPortal';
import { OcorrenciasPortal } from '@/components/dashboard/OcorrenciasPortal';
import { ResumoBlindagem } from '@/components/dashboard/ResumoBlindagem';
import { VeiculoSelector } from '@/components/dashboard/VeiculoSelector';
import { PortalLayout } from '@/components/layout/PortalLayout';
import { AtualizacoesPortal } from '@/components/timeline/AtualizacoesPortal';
import { BlindagemTimeline } from '@/components/timeline/BlindagemTimeline';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErroCarregamento, Vazio } from '@/components/ui/EstadoCarregamento';
import { EsqueletoDetalhe, EsqueletoLista } from '@/components/ui/Esqueleto';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/hooks/useAuth';
import { useTituloPagina } from '@/hooks/useTituloPagina';
import { acompanhar, minhasOrdens } from '@/services/portal.service';
import { primeiroNome } from '@/utils/formatacao';

/** O backend limita a página a 100; um cliente não costuma ter tantas OS. */
const LIMITE_ORDENS = 100;

export function PortalDashboardPage() {
  useTituloPagina('Acompanhamento da blindagem');
  const { usuario } = useAuth();
  const { id: idDaUrl } = useParams();
  const ordens = useApi((signal) => minhasOrdens({ pageSize: LIMITE_ORDENS }, signal), []);
  const lista = ordens.estado.dados?.data ?? [];
  const selecionadaId = idDaUrl ?? lista[0]?.id;

  return (
    <PortalLayout>
      <section aria-labelledby="titulo-portal" className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1
            id="titulo-portal"
            className="text-2xl font-semibold tracking-tight text-marinho-900 md:text-3xl"
          >
            Olá, {usuario ? primeiroNome(usuario.nome) : ''}!
          </h1>
          <p className="text-slate-600">Acompanhe aqui a blindagem dos seus veículos.</p>
        </div>
        {lista.length > 0 && (
          <Button variante="secondary" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" /> Imprimir acompanhamento
          </Button>
        )}
      </section>

      {ordens.estado.status === 'carregando' && !ordens.estado.dados && (
        <EsqueletoLista texto="Carregando seus veículos..." linhas={2} />
      )}
      {ordens.estado.status === 'erro' && (
        <ErroCarregamento erro={ordens.estado.erro} aoTentarNovamente={ordens.recarregar} />
      )}

      {ordens.estado.dados && lista.length === 0 && (
        <Card>
          <Vazio titulo="Nenhuma ordem de serviço encontrada">
            <p className="text-sm">
              Quando seu veículo der entrada na empresa, o acompanhamento aparecerá aqui.
            </p>
          </Vazio>
        </Card>
      )}

      {lista.length > 0 && (
        <>
          {/* Com um só veículo, a escolha não faz sentido: vai direto ao acompanhamento. */}
          {lista.length > 1 && (
            <section aria-labelledby="titulo-veiculos" className="space-y-3">
              <h2 id="titulo-veiculos" className="text-lg font-semibold text-slate-900">
                Seus veículos
              </h2>
              <VeiculoSelector ordens={lista} selecionadaId={selecionadaId} />
            </section>
          )}

          {selecionadaId && <DetalheOrdem key={selecionadaId} ordemId={selecionadaId} />}
        </>
      )}
    </PortalLayout>
  );
}

function DetalheOrdem({ ordemId }: { ordemId: string }) {
  const { estado, recarregar } = useApi((signal) => acompanhar(ordemId, signal), [ordemId]);

  if (estado.status === 'erro' && estado.erro.status === 404) {
    return (
      <Card>
        <Vazio titulo="Ordem de serviço não encontrada">
          <Link to="/portal" className="text-sm font-medium text-blue-700 hover:underline">
            Voltar aos meus veículos
          </Link>
        </Vazio>
      </Card>
    );
  }
  if (estado.status === 'erro') return <ErroCarregamento erro={estado.erro} aoTentarNovamente={recarregar} />;
  // Só exibe dados desta OS (ao trocar de veículo, não mostra a anterior).
  if (!estado.dados || estado.dados.id !== ordemId)
    return <EsqueletoDetalhe texto="Carregando o acompanhamento..." />;

  const ordem = estado.dados;
  return (
    <section aria-labelledby="titulo-ordem" className="space-y-6">
      <ResumoBlindagem ordem={ordem} />
      <Card titulo="Linha do tempo da blindagem">
        <BlindagemTimeline etapas={ordem.etapas} />
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <OcorrenciasPortal ocorrencias={ordem.ocorrencias} />
        <DocumentosPortal documentos={ordem.documentos} />
      </div>
      <AtualizacoesPortal itens={ordem.linhaDoTempo} />
    </section>
  );
}

/**
 * Esqueletos de carregamento: blocos cinza no formato do conteúdo que vai chegar. A tela não
 * "pula" quando os dados aparecem. A animação some para quem pede menos movimento (CSS global).
 * Leitores de tela ouvem só o texto de "carregando", nunca os blocos.
 */
interface EsqueletoProps {
  className?: string;
}

/** Bloco base. Tamanho e forma vêm da classe (ex.: "h-4 w-32"). */
export function Esqueleto({ className = '' }: EsqueletoProps) {
  return <span aria-hidden="true" className={`block animate-pulse rounded bg-slate-200 ${className}`} />;
}

interface AreaProps {
  /** Lido pelos leitores de tela. */
  texto: string;
  children: React.ReactNode;
  className?: string;
}

function AreaCarregando({ texto, children, className = '' }: AreaProps) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{texto}</span>
      {children}
    </div>
  );
}

/** Linhas de uma lista (ordens, clientes...). */
export function EsqueletoLista({ texto, linhas = 5 }: { texto: string; linhas?: number }) {
  return (
    <AreaCarregando texto={texto} className="divide-y divide-slate-100">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="flex items-center gap-4 py-4">
          <Esqueleto className="h-4 w-28" />
          <div className="flex-1 space-y-2">
            <Esqueleto className="h-4 w-2/5" />
            <Esqueleto className="h-3 w-3/5" />
          </div>
          <Esqueleto className="hidden h-6 w-24 rounded-full sm:block" />
        </div>
      ))}
    </AreaCarregando>
  );
}

/** Grade de indicadores (dashboard). */
export function EsqueletoIndicadores({ texto, quantidade = 8 }: { texto: string; quantidade?: number }) {
  return (
    <AreaCarregando texto={texto} className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {Array.from({ length: quantidade }, (_, i) => (
        <div key={i} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <Esqueleto className="h-3 w-3/4" />
          <Esqueleto className="h-7 w-10" />
        </div>
      ))}
    </AreaCarregando>
  );
}

/** Página de detalhe: título, cartões e uma área maior. */
export function EsqueletoDetalhe({ texto }: { texto: string }) {
  return (
    <AreaCarregando texto={texto} className="space-y-6">
      <div className="space-y-3">
        <Esqueleto className="h-4 w-32" />
        <Esqueleto className="h-8 w-64" />
        <Esqueleto className="h-4 w-48" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <Esqueleto className="h-5 w-24" />
            <Esqueleto className="h-4 w-4/5" />
            <Esqueleto className="h-3 w-3/5" />
          </div>
        ))}
      </div>
      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Esqueleto className="size-6 rounded-full" />
            <Esqueleto className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    </AreaCarregando>
  );
}

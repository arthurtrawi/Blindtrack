/**
 * Moldura das telas de entrada (login, esqueci/redefinir/alterar senha). No desktop, um
 * painel da marca à esquerda dá presença ao produto; no celular, só o formulário (o painel
 * seria rolagem sem utilidade). O painel é decorativo para leitores de tela, exceto o texto.
 */
import { BellRing, FileCheck2, Route } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/marca/Logo';

const DESTAQUES = [
  { icone: Route, texto: 'Cada etapa da blindagem acompanhada, do recebimento à entrega.' },
  { icone: BellRing, texto: 'Clientes avisados a cada mudança, sem precisar ligar.' },
  { icone: FileCheck2, texto: 'Ocorrências e documentos organizados por ordem de serviço.' },
] as const;

/** Trilha decorativa ao fundo do painel (mesma ideia do símbolo). */
function TrilhaDecorativa() {
  return (
    <svg
      viewBox="0 0 400 400"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute -right-24 -bottom-24 size-[28rem] opacity-[0.08]"
    >
      <polyline
        points="40,360 140,280 240,200 340,90"
        fill="none"
        className="stroke-sobre-marca"
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [40, 360],
        [140, 280],
        [240, 200],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="22" className="fill-sobre-marca" />
      ))}
      <circle cx="340" cy="90" r="34" className="fill-logo-destaque" />
    </svg>
  );
}

interface TelaAutenticacaoProps {
  children: ReactNode;
  largura?: 'sm' | 'md';
}

export function TelaAutenticacao({ children, largura = 'sm' }: TelaAutenticacaoProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden overflow-hidden bg-marca p-12 text-sobre-marca lg:flex lg:flex-col lg:justify-between">
        <Logo variante="sobreMarca" className="size-10" classeNome="text-xl" />
        <div className="relative max-w-md space-y-8">
          <p className="text-3xl leading-tight font-semibold tracking-tight">
            Blindagem acompanhada de ponta a ponta.
          </p>
          <ul className="space-y-4">
            {DESTAQUES.map(({ icone: Icone, texto }) => (
              <li key={texto} className="flex items-start gap-3 text-sobre-marca-suave">
                <Icone className="mt-0.5 size-5 shrink-0 text-blue-400" aria-hidden="true" />
                {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-sobre-marca-suave">
          Gestão e acompanhamento de blindagem automotiva
        </p>
        <TrilhaDecorativa />
      </aside>
      <main id="conteudo" className="flex flex-col items-center justify-center bg-slate-50 px-4 py-10">
        <div className={`w-full space-y-6 ${largura === 'md' ? 'max-w-md' : 'max-w-sm'}`}>{children}</div>
      </main>
    </div>
  );
}

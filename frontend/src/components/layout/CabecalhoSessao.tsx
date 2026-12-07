/**
 * Cabeçalho do portal do cliente e das telas de conta: marca e menu da conta.
 */
import { ShieldCheck } from 'lucide-react';
import { MenuUsuario } from '@/components/layout/MenuUsuario';

export function CabecalhoSessao({ subtitulo }: { subtitulo: string }) {
  return (
    <header className="bg-marinho-900 text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-6" aria-hidden="true" />
          <div className="leading-tight">
            <p className="font-semibold">BlindTrack</p>
            <p className="text-xs text-slate-300">{subtitulo}</p>
          </div>
        </div>
        <MenuUsuario variante="escura" />
      </div>
    </header>
  );
}

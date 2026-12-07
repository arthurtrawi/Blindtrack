/**
 * Cabeçalho do portal do cliente: marca e menu da conta. Some na impressão.
 */
import { MenuUsuario } from '@/components/layout/MenuUsuario';
import { Logo } from '@/components/marca/Logo';

export function CabecalhoSessao({ subtitulo }: { subtitulo: string }) {
  return (
    <header className="bg-marca text-sobre-marca print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Logo variante="sobreMarca" subtitulo={subtitulo} />
        <MenuUsuario variante="escura" />
      </div>
    </header>
  );
}

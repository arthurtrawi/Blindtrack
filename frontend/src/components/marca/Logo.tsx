/**
 * Logotipo do BlindTrack: escudo (proteção) com uma trilha de etapas que sobe até um ponto
 * azul (o acompanhamento). SVG próprio, sem dependências; o mesmo desenho do favicon.
 *
 * variante "sobreMarca": para as faixas escuras da marca (escudo branco, trilha marinho).
 * variante "padrao": para fundos claros (escudo marinho, trilha branca). No tema escuro o
 * marinho dos títulos vira claro e o branco vira escuro, então o símbolo se inverte junto.
 */
interface SimboloProps {
  variante?: 'padrao' | 'sobreMarca';
  /** Classe de tamanho (ex.: "size-8"). */
  className?: string;
}

export function SimboloLogo({ variante = 'padrao', className = 'size-8' }: SimboloProps) {
  const sobreMarca = variante === 'sobreMarca';
  const escudo = sobreMarca ? 'fill-sobre-marca' : 'fill-marinho-900';
  const trilha = sobreMarca ? 'stroke-marca' : 'stroke-white';
  const pontos = sobreMarca ? 'fill-marca' : 'fill-white';
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      <path className={escudo} d="M16 1.5 28 6v9.2c0 7.4-5.1 12.9-12 15.3C9.1 28.1 4 22.6 4 15.2V6z" />
      <polyline
        className={trilha}
        points="10,21 16,16.5 22,11"
        fill="none"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className={pontos} cx="10" cy="21" r="2.4" />
      <circle className={pontos} cx="16" cy="16.5" r="2.4" />
      <circle className="fill-logo-destaque" cx="22" cy="11" r="3.2" />
    </svg>
  );
}

interface LogoProps extends SimboloProps {
  subtitulo?: string;
  /** Tamanho do nome (classe de texto). */
  classeNome?: string;
}

/** Símbolo + nome "BlindTrack" (+ subtítulo opcional). O nome é texto real (acessível). */
export function Logo({
  variante = 'padrao',
  className = 'size-8',
  subtitulo,
  classeNome = 'text-base',
}: LogoProps) {
  const sobreMarca = variante === 'sobreMarca';
  return (
    <span className="inline-flex items-center gap-2.5">
      <SimboloLogo variante={variante} className={className} />
      <span className="leading-tight">
        <span
          className={`block font-semibold tracking-tight ${classeNome} ${
            sobreMarca ? 'text-sobre-marca' : 'text-marinho-900'
          }`}
        >
          Blind<span className={sobreMarca ? 'text-blue-400' : 'text-blue-700'}>Track</span>
        </span>
        {subtitulo && (
          <span className={`block text-xs ${sobreMarca ? 'text-sobre-marca-suave' : 'text-slate-600'}`}>
            {subtitulo}
          </span>
        )}
      </span>
    </span>
  );
}

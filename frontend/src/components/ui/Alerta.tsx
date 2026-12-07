/**
 * Aviso em destaque (erro, alerta, sucesso, informação): a ÚNICA fonte das cores de estado
 * nas mensagens. Pares de cor com contraste ≥ 7:1 (texto 800/900 sobre fundo 50).
 *
 * Papel para tecnologias assistivas: erro é anunciado na hora (role="alert"); os demais,
 * de forma educada (role="status"). Avisos fixos da página podem usar papel="nenhum".
 */
import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type TomAlerta = 'erro' | 'aviso' | 'sucesso' | 'info';

const TONS: Record<TomAlerta, { classes: string; icone: LucideIcon; papel: 'alert' | 'status' }> = {
  erro: { classes: 'border-red-200 bg-red-50 text-red-800', icone: XCircle, papel: 'alert' },
  aviso: { classes: 'border-amber-300 bg-amber-50 text-amber-900', icone: AlertTriangle, papel: 'status' },
  sucesso: { classes: 'border-green-200 bg-green-50 text-green-900', icone: CheckCircle2, papel: 'status' },
  info: { classes: 'border-blue-200 bg-blue-50 text-blue-900', icone: Info, papel: 'status' },
};

interface AlertaProps {
  tom: TomAlerta;
  titulo?: ReactNode;
  children?: ReactNode;
  id?: string;
  /** "nenhum": aviso permanente da página, que não deve ser anunciado como novidade. */
  papel?: 'alert' | 'status' | 'nenhum';
  icone?: LucideIcon | null;
  className?: string;
}

export function Alerta({ tom, titulo, children, id, papel, icone, className = '' }: AlertaProps) {
  const estilo = TONS[tom];
  const Icone = icone === null ? null : (icone ?? estilo.icone);
  const role = papel === 'nenhum' ? undefined : (papel ?? estilo.papel);
  return (
    <div
      id={id}
      role={role}
      className={`flex items-start gap-2 rounded-md border p-3 text-sm ${estilo.classes} ${className}`}
    >
      {Icone && <Icone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
      <div className="min-w-0 flex-1 space-y-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children}
      </div>
    </div>
  );
}

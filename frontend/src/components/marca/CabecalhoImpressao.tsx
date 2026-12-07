/**
 * Só no papel: marca e data/hora da impressão no topo da página impressa (os menus e
 * cabeçalhos da tela somem na impressão).
 */
import { Logo } from '@/components/marca/Logo';
import { formatarDataHora } from '@/utils/formatacao';

export function CabecalhoImpressao() {
  return (
    <div className="mb-4 hidden items-center justify-between border-b border-slate-300 pb-3 print:flex">
      <Logo />
      <p className="text-xs text-slate-600">Impresso em {formatarDataHora(new Date().toISOString())}</p>
    </div>
  );
}

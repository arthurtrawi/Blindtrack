import { Inbox, Loader2, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ApiError } from '@/services/api';
import { Button } from './Button';
import { Alerta } from '@/components/ui/Alerta';

export function Carregando({ texto = 'Carregando...' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-6 text-sm text-slate-600">
      <Loader2 className="size-5 animate-spin text-blue-700" aria-hidden="true" />
      {texto}
    </div>
  );
}

interface ErroProps {
  erro: ApiError;
  aoTentarNovamente?: () => void;
}

/** Nunca deixa a tela em branco: mensagem compreensível + "Tentar novamente". */
export function ErroCarregamento({ erro, aoTentarNovamente }: ErroProps) {
  return (
    <Alerta tom="erro" titulo={erro.message}>
      {erro.requestId && <p className="text-xs text-red-700">Código para o suporte: {erro.requestId}</p>}
      {aoTentarNovamente && (
        <Button variante="secondary" tamanho="sm" onClick={aoTentarNovamente} className="mt-1">
          <RotateCcw className="size-4" aria-hidden="true" />
          Tentar novamente
        </Button>
      )}
    </Alerta>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center text-slate-600">
      <Inbox className="size-8 text-slate-400" aria-hidden="true" />
      <p className="font-medium text-slate-800">{titulo}</p>
      {children}
    </div>
  );
}

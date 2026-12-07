import { Badge } from '@/components/ui/Badge';
import type { StatusOrdemServico } from '@/types/ordemServico';
import { ATRASO, STATUS_OS } from '@/utils/status';

type Tamanho = 'normal' | 'grande';

export function StatusOsBadge({ status, tamanho }: { status: StatusOrdemServico; tamanho?: Tamanho }) {
  const { rotulo, tom, icone } = STATUS_OS[status];
  return <Badge tom={tom} texto={rotulo} icone={icone} tamanho={tamanho} />;
}

export function AtrasoBadge({ tamanho }: { tamanho?: Tamanho }) {
  return <Badge tom={ATRASO.tom} texto={ATRASO.rotulo} icone={ATRASO.icone} tamanho={tamanho} />;
}

/**
 * Exige sessão. Sem sessão, leva ao login guardando o destino para voltar depois.
 * Com senha provisória, leva à troca de senha (a API também recusa as outras rotas).
 * Não é mecanismo de segurança: o backend autoriza cada chamada.
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { TelaCarregando } from '@/components/layout/TelaCarregando';
import { useAuth } from '@/hooks/useAuth';

export const ROTA_ALTERAR_SENHA = '/alterar-senha';

export interface EstadoNavegacaoLogin {
  de?: string;
}

export function ProtectedRoute() {
  const { status, motivoSaida, usuario } = useAuth();
  const local = useLocation();

  if (status === 'verificando') return <TelaCarregando />;
  if (status === 'anonimo') {
    const destino = motivoSaida === 'expirada' ? '/login?expirada=1' : '/login';
    const estado: EstadoNavegacaoLogin = { de: `${local.pathname}${local.search}` };
    return <Navigate to={destino} replace state={estado} />;
  }
  if (usuario?.deveTrocarSenha && local.pathname !== ROTA_ALTERAR_SENHA) {
    return <Navigate to={ROTA_ALTERAR_SENHA} replace />;
  }
  return <Outlet />;
}

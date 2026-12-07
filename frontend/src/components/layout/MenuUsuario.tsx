/**
 * Menu da conta (painel e portal): avatar com as iniciais + nome. Abre "Alterar senha" e
 * "Sair". É o mesmo lugar no desktop e no celular, como na maioria dos sistemas.
 */
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MenuSuspenso } from '@/components/ui/MenuSuspenso';
import { useAuth } from '@/hooks/useAuth';
import { iniciais } from '@/utils/formatacao';
import { ROTULO_PERFIL } from '@/utils/permissoes';

export function MenuUsuario({ variante = 'clara' }: { variante?: 'clara' | 'escura' }) {
  const { usuario, sair } = useAuth();
  const navegar = useNavigate();
  if (!usuario) return null;

  async function aoSair() {
    await sair();
    navegar('/login', { replace: true });
  }

  const escura = variante === 'escura';
  return (
    <MenuSuspenso
      rotulo={`Conta: ${usuario.nome}`}
      classeGatilho={`flex items-center gap-2 rounded-md p-1.5 text-left text-sm ${
        escura ? 'text-white hover:bg-white/10' : 'text-slate-900 hover:bg-slate-100'
      }`}
      gatilho={
        <>
          <span
            aria-hidden="true"
            className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${
              escura ? 'bg-white text-marinho-900' : 'bg-marinho-900 text-white'
            }`}
          >
            {iniciais(usuario.nome)}
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-medium">{usuario.nome}</span>
            <span className={`block text-xs ${escura ? 'text-slate-300' : 'text-slate-600'}`}>
              {ROTULO_PERFIL[usuario.perfil]}
            </span>
          </span>
          <ChevronDown
            className={`size-4 ${escura ? 'text-slate-300' : 'text-slate-500'}`}
            aria-hidden="true"
          />
        </>
      }
      cabecalho={
        <div className="text-sm leading-tight">
          <p className="font-medium text-slate-900">{usuario.nome}</p>
          <p className="truncate text-xs text-slate-600">{usuario.email}</p>
        </div>
      }
      itens={[
        { rotulo: 'Alterar senha', icone: KeyRound, para: '/alterar-senha' },
        { rotulo: 'Sair', icone: LogOut, aoSelecionar: () => void aoSair() },
      ]}
    />
  );
}

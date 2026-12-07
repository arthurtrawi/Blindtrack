/**
 * Menu da conta (painel e portal): avatar com as iniciais + nome. Abre "Alterar senha", a
 * escolha do tema (sistema/claro/escuro) e "Sair". É o mesmo lugar no desktop e no celular.
 */
import { ChevronDown, KeyRound, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MenuSuspenso } from '@/components/ui/MenuSuspenso';
import { useAuth } from '@/hooks/useAuth';
import { useTema } from '@/hooks/useTema';
import { iniciais } from '@/utils/formatacao';
import { ROTULO_PERFIL } from '@/utils/permissoes';

export function MenuUsuario({ variante = 'clara' }: { variante?: 'clara' | 'escura' }) {
  const { usuario, sair } = useAuth();
  const navegar = useNavigate();
  const tema = useTema();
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
        escura ? 'text-sobre-marca hover:bg-sobre-marca/10' : 'text-slate-900 hover:bg-slate-100'
      }`}
      gatilho={
        <>
          <span
            aria-hidden="true"
            className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${
              escura ? 'bg-sobre-marca text-marca' : 'bg-marinho-900 text-white'
            }`}
          >
            {iniciais(usuario.nome)}
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-medium">{usuario.nome}</span>
            <span className={`block text-xs ${escura ? 'text-sobre-marca-suave' : 'text-slate-600'}`}>
              {ROTULO_PERFIL[usuario.perfil]}
            </span>
          </span>
          <ChevronDown
            className={`size-4 ${escura ? 'text-sobre-marca-suave' : 'text-slate-500'}`}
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
        {
          rotulo: 'Tema do sistema',
          icone: Monitor,
          marcado: tema.preferencia === 'sistema',
          separadorAntes: true,
          aoSelecionar: () => tema.definir('sistema'),
        },
        {
          rotulo: 'Tema claro',
          icone: Sun,
          marcado: tema.preferencia === 'claro',
          aoSelecionar: () => tema.definir('claro'),
        },
        {
          rotulo: 'Tema escuro',
          icone: Moon,
          marcado: tema.preferencia === 'escuro',
          aoSelecionar: () => tema.definir('escuro'),
        },
        { rotulo: 'Sair', icone: LogOut, separadorAntes: true, aoSelecionar: () => void aoSair() },
      ]}
    />
  );
}

/**
 * Menu suspenso acessível (padrão "menu button" do WAI-ARIA APG):
 * - o botão anuncia que abre um menu (aria-haspopup, aria-expanded);
 * - ao abrir, o foco vai para o primeiro item; ↑/↓ percorrem (circular), Home/End vão às
 *   pontas; Esc fecha e devolve o foco ao botão; Tab ou clique fora fecham;
 * - itens podem ser ações (botão) ou links de navegação.
 * Usado no menu da conta e nas ações secundárias da OS e das etapas.
 */
import { Check, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface ItemMenu {
  rotulo: string;
  icone?: LucideIcon;
  /** Ação destrutiva (ex.: cancelar OS): texto em vermelho. */
  perigo?: boolean;
  aoSelecionar?: () => void;
  /** Navegação: renderiza um link. */
  para?: string;
  /** Opção de escolha única (ex.: tema): vira "menuitemradio" com marca de seleção. */
  marcado?: boolean;
  /** Linha divisória antes do item (separa grupos). */
  separadorAntes?: boolean;
}

interface MenuSuspensoProps {
  /** Conteúdo do botão que abre o menu. */
  gatilho: ReactNode;
  /** Nome acessível do botão, quando o conteúdo visível não basta (ex.: só um ícone). */
  rotulo?: string;
  itens: readonly ItemMenu[];
  /** Bloco informativo no topo do menu (ex.: nome e e-mail do usuário). */
  cabecalho?: ReactNode;
  classeGatilho?: string;
  alinhamento?: 'esquerda' | 'direita';
}

export function MenuSuspenso({
  gatilho,
  rotulo,
  itens,
  cabecalho,
  classeGatilho = '',
  alinhamento = 'direita',
}: MenuSuspensoProps) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const refsItens = useRef<(HTMLElement | null)[]>([]);

  const focarItem = (indice: number) => {
    const total = itens.length;
    refsItens.current[((indice % total) + total) % total]?.focus();
  };

  function fechar(devolverFoco = true) {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  }

  useEffect(() => {
    if (!aberto) return;
    refsItens.current[0]?.focus();
    const aoClicarFora = (evento: MouseEvent) => {
      if (!raiz.current?.contains(evento.target as Node)) setAberto(false);
    };
    document.addEventListener('mousedown', aoClicarFora);
    return () => document.removeEventListener('mousedown', aoClicarFora);
  }, [aberto]);

  function aoTeclarNoMenu(evento: KeyboardEvent) {
    const atual = refsItens.current.findIndex((el) => el === document.activeElement);
    const teclas: Record<string, () => void> = {
      ArrowDown: () => focarItem(atual + 1),
      ArrowUp: () => focarItem(atual - 1),
      Home: () => focarItem(0),
      End: () => focarItem(itens.length - 1),
      Escape: () => fechar(),
      Tab: () => fechar(false),
    };
    const acao = teclas[evento.key];
    if (!acao) return;
    if (evento.key !== 'Tab') evento.preventDefault();
    acao();
  }

  function aoTeclarNoBotao(evento: KeyboardEvent) {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      setAberto(true);
    }
  }

  const classeItem = (perigo?: boolean) =>
    `flex w-full items-center gap-2 px-3 py-2 text-left text-sm outline-none focus-visible:bg-slate-100 hover:bg-slate-100 ${
      perigo ? 'text-red-800' : 'text-slate-800'
    }`;

  return (
    <div ref={raiz} className="relative">
      <button
        ref={botao}
        type="button"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        aria-label={rotulo}
        onClick={() => setAberto((v) => !v)}
        onKeyDown={aoTeclarNoBotao}
        className={classeGatilho}
      >
        {gatilho}
      </button>
      {aberto && (
        <div
          className={`absolute top-full z-40 mt-1 min-w-52 overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg ${
            alinhamento === 'direita' ? 'right-0' : 'left-0'
          }`}
        >
          {cabecalho && <div className="border-b border-slate-100 px-3 pt-1 pb-2">{cabecalho}</div>}
          <ul id={id} role="menu" aria-label={rotulo} onKeyDown={aoTeclarNoMenu} className="py-0.5">
            {itens.map((item, indice) => {
              const conteudo = (
                <>
                  {item.icone && <item.icone className="size-4 shrink-0" aria-hidden="true" />}
                  <span className="flex-1">{item.rotulo}</span>
                  {item.marcado && <Check className="size-4 shrink-0 text-blue-700" aria-hidden="true" />}
                </>
              );
              const registrar = (el: HTMLElement | null) => {
                refsItens.current[indice] = el;
              };
              return (
                <li
                  key={item.rotulo}
                  role="none"
                  className={item.separadorAntes ? 'mt-1 border-t border-slate-100 pt-1' : undefined}
                >
                  {item.para ? (
                    <Link
                      ref={registrar}
                      role="menuitem"
                      tabIndex={-1}
                      to={item.para}
                      onClick={() => fechar(false)}
                      className={classeItem(item.perigo)}
                    >
                      {conteudo}
                    </Link>
                  ) : (
                    <button
                      ref={registrar}
                      type="button"
                      role={item.marcado === undefined ? 'menuitem' : 'menuitemradio'}
                      aria-checked={item.marcado}
                      tabIndex={-1}
                      onClick={() => {
                        fechar();
                        item.aoSelecionar?.();
                      }}
                      className={classeItem(item.perigo)}
                    >
                      {conteudo}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

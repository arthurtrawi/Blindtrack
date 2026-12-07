/**
 * Redefinição de senha pelo link recebido por e-mail (/redefinir-senha#token=...).
 *
 * O token vem no fragmento (#), que o navegador não envia ao servidor. Assim que a tela abre,
 * ele é guardado na memória e apagado da barra de endereço, para não ficar no histórico.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Eye, EyeOff, KeyRound, LinkIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { useTituloPagina } from '@/hooks/useTituloPagina';
import { ApiError } from '@/services/api';
import * as authService from '@/services/auth.service';
import { aplicarErrosDaApi } from '@/utils/formularios';
import { campoSenha } from '@/utils/validacao';

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const esquema = z
  .object({ novaSenha: campoSenha, confirmacao: z.string().min(1, 'Repita a nova senha') })
  .refine((d) => d.novaSenha === d.confirmacao, {
    message: 'As senhas não conferem',
    path: ['confirmacao'],
  });
type Dados = z.infer<typeof esquema>;

/** Estado de navegação que a tela de login usa para confirmar a redefinição. */
export interface EstadoSenhaRedefinida {
  senhaRedefinida: true;
}

function tokenDoFragmento(fragmento: string): string | null {
  const token = new URLSearchParams(fragmento.replace(/^#/, '')).get('token');
  return token && FORMATO_TOKEN.test(token) ? token : null;
}

export function RedefinirSenhaPage() {
  useTituloPagina('Criar nova senha');
  const navegar = useNavigate();
  const local = useLocation();
  const { usuario, sair } = useAuth();
  // Lido uma vez só: em seguida o fragmento é apagado do endereço.
  const [token] = useState(() => tokenDoFragmento(local.hash));
  const [linkInvalido, setLinkInvalido] = useState(token === null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [mostrar, setMostrar] = useState(false);

  useEffect(() => {
    if (local.hash) navegar({ pathname: local.pathname, hash: '' }, { replace: true });
  }, [local.hash, local.pathname, navegar]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Dados>({ resolver: zodResolver(esquema), defaultValues: { novaSenha: '', confirmacao: '' } });

  async function salvar({ novaSenha }: Dados) {
    if (!token) return;
    setErroGeral(null);
    try {
      await authService.redefinirSenha(token, novaSenha);
      // A API encerrou todas as sessões; se havia uma aberta neste navegador, sai dela também.
      if (usuario) await sair();
      const estado: EstadoSenhaRedefinida = { senhaRedefinida: true };
      navegar('/login', { replace: true, state: estado });
    } catch (erro) {
      if (erro instanceof ApiError && erro.code === 'LINK_REDEFINICAO_INVALIDO') {
        setLinkInvalido(true);
        return;
      }
      setErroGeral(aplicarErrosDaApi(erro, setError, ['novaSenha'] as const));
    }
  }

  const tipo = mostrar ? 'text' : 'password';

  return (
    <main
      id="conteudo"
      className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-10"
    >
      <div className="w-full max-w-sm space-y-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <span className="rounded-xl bg-marinho-900 p-3 text-white shadow-sm">
            <KeyRound className="size-8" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-marinho-900">Criar nova senha</h1>
        </header>

        {linkInvalido ? (
          <div
            role="alert"
            className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900"
          >
            <p className="flex items-center gap-2 font-semibold">
              <LinkIcon className="size-5" aria-hidden="true" /> Link inválido ou expirado
            </p>
            <p>
              Este link de redefinição não vale mais: ele expira em pouco tempo, só pode ser usado uma vez e
              deixa de valer quando um link novo é pedido.
            </p>
            <Link to="/esqueci-senha" className="font-medium text-blue-700 underline underline-offset-4">
              Pedir um link novo
            </Link>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={handleSubmit(salvar)}
            className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
            aria-describedby={erroGeral ? 'erro-redefinir' : undefined}
          >
            {erroGeral && (
              <p
                id="erro-redefinir"
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {erroGeral}
              </p>
            )}
            <Input
              rotulo="Nova senha"
              type={tipo}
              autoComplete="new-password"
              autoFocus
              dica="Mínimo de 10 caracteres, com letras e números."
              erro={errors.novaSenha?.message}
              acessorio={
                <button
                  type="button"
                  onClick={() => setMostrar((v) => !v)}
                  aria-label={mostrar ? 'Ocultar senhas' : 'Mostrar senhas'}
                  aria-pressed={mostrar}
                  className="rounded p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                >
                  {mostrar ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              }
              {...register('novaSenha')}
            />
            <Input
              rotulo="Repita a nova senha"
              type={tipo}
              autoComplete="new-password"
              erro={errors.confirmacao?.message}
              {...register('confirmacao')}
            />
            <Button type="submit" carregando={isSubmitting} className="w-full">
              Salvar nova senha
            </Button>
          </form>
        )}

        <div className="flex justify-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Voltar para o login
          </Link>
        </div>
      </div>
    </main>
  );
}

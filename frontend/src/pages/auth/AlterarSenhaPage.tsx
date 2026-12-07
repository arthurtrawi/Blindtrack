/**
 * Troca da própria senha. Dois modos:
 * - obrigatório: a senha é provisória (criada/redefinida pelo ADMIN ou pelo seed). O
 *   ProtectedRoute traz o usuário para cá e a API recusa as outras rotas até a troca;
 * - voluntário: aberto pelo link "Alterar senha" do cabeçalho.
 * Depois da troca, o backend revoga as outras sessões e mantém esta (cookie novo).
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, ArrowLeft, Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { useTituloPagina } from '@/hooks/useTituloPagina';
import { useToast } from '@/hooks/useToast';
import { ApiError } from '@/services/api';
import * as authService from '@/services/auth.service';
import { aplicarErrosDaApi } from '@/utils/formularios';
import { rotaInicial } from '@/utils/permissoes';
import { campoSenha } from '@/utils/validacao';

const esquema = z
  .object({
    senhaAtual: z.string().min(1, 'Informe a senha atual'),
    novaSenha: campoSenha,
    confirmacao: z.string().min(1, 'Repita a nova senha'),
  })
  .refine((d) => d.novaSenha === d.confirmacao, {
    message: 'As senhas não conferem',
    path: ['confirmacao'],
  })
  .refine((d) => d.novaSenha !== d.senhaAtual, {
    message: 'A nova senha deve ser diferente da atual',
    path: ['novaSenha'],
  });
type Dados = z.infer<typeof esquema>;

const CAMPOS = ['senhaAtual', 'novaSenha'] as const;

export function AlterarSenhaPage() {
  useTituloPagina('Alterar senha');
  const { usuario, sair, recarregarSessao } = useAuth();
  const { notificar } = useToast();
  const navegar = useNavigate();
  const [mostrar, setMostrar] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Dados>({
    resolver: zodResolver(esquema),
    defaultValues: { senhaAtual: '', novaSenha: '', confirmacao: '' },
  });

  if (!usuario) return null;
  const obrigatoria = usuario.deveTrocarSenha;
  const inicio = rotaInicial(usuario.perfil);

  async function salvar(dados: Dados) {
    setErroGeral(null);
    try {
      await authService.alterarSenha(dados.senhaAtual, dados.novaSenha);
      await recarregarSessao();
      notificar('sucesso', 'Senha alterada. As outras sessões abertas com a senha antiga foram encerradas.');
      navegar(inicio, { replace: true });
    } catch (erro) {
      if (erro instanceof ApiError && erro.code === 'SENHA_ATUAL_INCORRETA') {
        setError('senhaAtual', { message: 'Senha atual incorreta' }, { shouldFocus: true });
        return;
      }
      setErroGeral(aplicarErrosDaApi(erro, setError, CAMPOS));
    }
  }

  async function aoSair() {
    setSaindo(true);
    await sair();
    navegar('/login', { replace: true });
  }

  const tipo = mostrar ? 'text' : 'password';
  const botaoMostrar = (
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
  );

  return (
    <main
      id="conteudo"
      className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-10"
    >
      <div className="w-full max-w-md space-y-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <span className="rounded-xl bg-marinho-900 p-3 text-white shadow-sm">
            <KeyRound className="size-8" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-marinho-900">
              {obrigatoria ? 'Crie a sua senha' : 'Alterar senha'}
            </h1>
            <p className="text-sm text-slate-600">{usuario.email}</p>
          </div>
        </header>

        {obrigatoria && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Você entrou com uma <strong>senha provisória</strong>. Para proteger a sua conta, crie uma senha
              pessoal antes de continuar.
            </p>
          </div>
        )}

        <form
          noValidate
          onSubmit={handleSubmit(salvar)}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
          aria-describedby={erroGeral ? 'erro-senha' : undefined}
        >
          {erroGeral && (
            <p
              id="erro-senha"
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {erroGeral}
            </p>
          )}
          {/* Campo oculto: ajuda gerenciadores de senha a associar a nova senha à conta. */}
          <input type="hidden" name="username" autoComplete="username" value={usuario.email} readOnly />
          <Input
            rotulo={obrigatoria ? 'Senha provisória (atual)' : 'Senha atual'}
            type={tipo}
            autoComplete="current-password"
            autoFocus
            erro={errors.senhaAtual?.message}
            acessorio={botaoMostrar}
            {...register('senhaAtual')}
          />
          <Input
            rotulo="Nova senha"
            type={tipo}
            autoComplete="new-password"
            dica="Mínimo de 10 caracteres, com letras e números."
            erro={errors.novaSenha?.message}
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

        <div className="flex justify-center">
          {obrigatoria ? (
            <Button variante="ghost" onClick={aoSair} carregando={saindo}>
              {!saindo && <LogOut className="size-4" aria-hidden="true" />}
              Sair sem trocar
            </Button>
          ) : (
            <Link
              to={inicio}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 underline-offset-4 hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden="true" /> Voltar
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

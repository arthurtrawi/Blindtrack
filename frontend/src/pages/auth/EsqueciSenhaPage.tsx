/**
 * "Esqueci a senha": pede o link de redefinição por e-mail.
 * A resposta é a mesma exista ou não o e-mail (a API não revela quem tem conta), então a
 * tela também mostra sempre a mesma confirmação.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, MailCheck, Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useTituloPagina } from '@/hooks/useTituloPagina';
import { ApiError } from '@/services/api';
import * as authService from '@/services/auth.service';
import { Alerta } from '@/components/ui/Alerta';

const esquema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail').pipe(z.email('E-mail inválido')),
});
type Dados = z.infer<typeof esquema>;

export function EsqueciSenhaPage() {
  useTituloPagina('Esqueci a senha');
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Dados>({ resolver: zodResolver(esquema), defaultValues: { email: '' } });

  async function aoEnviar({ email }: Dados) {
    setErroGeral(null);
    try {
      await authService.esqueciSenha(email);
      setEnviadoPara(email);
    } catch (erro) {
      setErroGeral(
        erro instanceof ApiError && (erro.status === 429 || erro.code === 'REDE' || erro.code === 'TIMEOUT')
          ? erro.message
          : 'Não foi possível enviar o pedido agora. Tente novamente em instantes.',
      );
    }
  }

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
          <h1 className="text-2xl font-semibold tracking-tight text-marinho-900">Esqueci a senha</h1>
        </header>

        {enviadoPara ? (
          <Alerta tom="sucesso" icone={MailCheck} titulo="Verifique o seu e-mail" className="shadow-sm">
            <p>
              Se <strong className="break-all">{enviadoPara}</strong> estiver cadastrado, você vai receber em
              instantes um link para criar uma nova senha.
            </p>
            <p>O link vale por pouco tempo e só pode ser usado uma vez. Confira também a caixa de spam.</p>
          </Alerta>
        ) : (
          <form
            noValidate
            onSubmit={handleSubmit(aoEnviar)}
            className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
            aria-describedby={erroGeral ? 'erro-esqueci' : undefined}
          >
            <p className="text-sm text-slate-600">
              Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.
            </p>
            {erroGeral && (
              <Alerta tom="erro" id="erro-esqueci">
                {erroGeral}
              </Alerta>
            )}
            <Input
              rotulo="E-mail"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoFocus
              erro={errors.email?.message}
              {...register('email')}
            />
            <Button type="submit" carregando={isSubmitting} className="w-full">
              {!isSubmitting && <Send className="size-4" aria-hidden="true" />}
              Enviar link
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

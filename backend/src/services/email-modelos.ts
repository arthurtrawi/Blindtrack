/**
 * Modelos dos e-mails do sistema: sempre em texto puro E em HTML simples (sem imagens
 * externas nem rastreadores). Todo dado variável é escapado no HTML.
 */
import type { Email } from './email.service.js';

function escaparHtml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

function moldura(conteudoHtml: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px;border:1px solid #e2e8f0">
    <p style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#0b2545">BlindTrack</p>
    ${conteudoHtml}
    <p style="margin:28px 0 0;font-size:12px;color:#64748b">Mensagem automática. Não responda este e-mail.</p>
  </div>
</body>
</html>`;
}

export function emailRedefinicaoSenha(dados: {
  para: string;
  nome: string;
  link: string;
  minutos: number;
}): Email {
  const nome = primeiroNome(dados.nome);
  return {
    para: dados.para,
    assunto: 'Redefinição de senha do BlindTrack',
    texto: [
      `Olá, ${nome}!`,
      '',
      'Recebemos um pedido para redefinir a senha da sua conta no BlindTrack.',
      `Para criar uma senha nova, abra o link abaixo (vale por ${dados.minutos} minutos e só pode ser usado uma vez):`,
      '',
      dados.link,
      '',
      'Se não foi você, ignore este e-mail: a sua senha atual continua valendo.',
    ].join('\n'),
    html: moldura(`
    <p style="margin:0 0 12px">Olá, ${escaparHtml(nome)}!</p>
    <p style="margin:0 0 12px">Recebemos um pedido para redefinir a senha da sua conta no BlindTrack.</p>
    <p style="margin:24px 0">
      <a href="${escaparHtml(dados.link)}" style="background:#0b2545;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:bold">Criar nova senha</a>
    </p>
    <p style="margin:0 0 12px;font-size:14px;color:#334155">O link vale por ${dados.minutos} minutos e só pode ser usado uma vez.</p>
    <p style="margin:0;font-size:14px;color:#334155">Se não foi você, ignore este e-mail: a sua senha atual continua valendo.</p>`),
  };
}

export function emailSenhaRedefinida(dados: { para: string; nome: string; quando: Date }): Email {
  const nome = primeiroNome(dados.nome);
  const quando = dados.quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return {
    para: dados.para,
    assunto: 'A sua senha do BlindTrack foi alterada',
    texto: [
      `Olá, ${nome}!`,
      '',
      `A senha da sua conta no BlindTrack foi redefinida em ${quando} (horário de Brasília).`,
      'Por segurança, as sessões abertas em outros dispositivos foram encerradas.',
      '',
      'Se não foi você, procure imediatamente o administrador do sistema.',
    ].join('\n'),
    html: moldura(`
    <p style="margin:0 0 12px">Olá, ${escaparHtml(nome)}!</p>
    <p style="margin:0 0 12px">A senha da sua conta no BlindTrack foi redefinida em <strong>${escaparHtml(quando)}</strong> (horário de Brasília).</p>
    <p style="margin:0 0 12px">Por segurança, as sessões abertas em outros dispositivos foram encerradas.</p>
    <p style="margin:0;font-weight:bold;color:#991b1b">Se não foi você, procure imediatamente o administrador do sistema.</p>`),
  };
}

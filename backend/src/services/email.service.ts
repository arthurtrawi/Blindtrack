/**
 * Envio de e-mail. O destino depende do ambiente:
 * - testes (NODE_ENV=test): caixa de saída em memória, consultada pelos testes;
 * - EMAIL_ARQUIVO_DIR (fora de produção): um arquivo JSON por e-mail (testes E2E);
 * - SMTP_HOST definido: servidor SMTP real (ou o Mailpit, no desenvolvimento);
 * - sem SMTP: em desenvolvimento, a mensagem aparece no log; em produção, só um aviso de
 *   que não foi enviada (o conteúdo, que pode ter links de acesso, nunca vai para o log).
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface Email {
  para: string;
  assunto: string;
  texto: string;
  html: string;
}

/** Só em testes: e-mails "enviados", na ordem. */
export const caixaDeSaidaTeste: Email[] = [];

let transporte: Transporter | null = null;
function obterTransporte(host: string): Transporter {
  transporte ??= nodemailer.createTransport({
    host,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transporte;
}

export async function enviarEmail(email: Email): Promise<void> {
  if (env.NODE_ENV === 'test') {
    caixaDeSaidaTeste.push(email);
    return;
  }

  if (env.EMAIL_ARQUIVO_DIR && env.NODE_ENV !== 'production') {
    const pasta = path.resolve(env.EMAIL_ARQUIVO_DIR);
    await mkdir(pasta, { recursive: true });
    const nome = `${Date.now()}-${randomUUID()}.json`;
    await writeFile(path.join(pasta, nome), JSON.stringify(email, null, 2));
    return;
  }

  if (!env.SMTP_HOST) {
    if (env.NODE_ENV === 'production') {
      logger.warn({ assunto: email.assunto }, 'E-mail NÃO enviado: configure SMTP_HOST');
      return;
    }
    logger.info(
      { para: email.para, assunto: email.assunto },
      `E-mail (sem SMTP configurado, só no log):\n${email.texto}`,
    );
    return;
  }

  await obterTransporte(env.SMTP_HOST).sendMail({
    from: env.EMAIL_REMETENTE,
    to: email.para,
    subject: email.assunto,
    text: email.texto,
    html: email.html,
  });
  logger.info({ assunto: email.assunto }, 'E-mail enviado');
}

/**
 * Carrega e valida as variáveis de ambiente com Zod.
 * Se faltar algo ou houver valor inválido, a aplicação não sobe e mostra o problema
 * ("fail fast"), em vez de falhar mais tarde em produção.
 */
import 'dotenv/config';
import { z } from 'zod';

/**
 * Texto opcional. Vazio conta como ausente: o Docker Compose repassa `${VAR:-}` como ""
 * quando a variável não está no .env, e isso não pode impedir a API de subir.
 */
const textoOpcional = z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((valor) =>
      valor
        .split(',')
        .map((origem) => origem.trim())
        .filter((origem) => origem.length > 0),
    ),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter pelo menos 32 caracteres'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN deve ter o formato <número><s|m|h|d>, ex.: 8h')
    .default('8h'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  LOGIN_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  // Bloqueio por conta: N senhas erradas seguidas bloqueiam o login daquele e-mail por M minutos.
  LOGIN_BLOQUEIO_TENTATIVAS: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_BLOQUEIO_MINUTOS: z.coerce.number().int().min(1).max(1440).default(15),

  // Em produção, quantos proxies (nginx, HTTPS...) ficam na frente da API. Define qual IP o
  // rate limit e a auditoria enxergam; errar para mais permite falsificar o IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),

  // Endereço público do site: base dos links enviados por e-mail (ex.: redefinição de senha).
  APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  // "Esqueci a senha": validade do link e pedidos por IP (a cada 15 min).
  REDEFINICAO_SENHA_MINUTOS: z.coerce.number().int().min(5).max(1440).default(30),
  REDEFINICAO_SENHA_LIMITE_IP: z.coerce.number().int().positive().default(5),

  // E-mail. Sem SMTP_HOST, fora de produção as mensagens só aparecem no log da API.
  SMTP_HOST: textoOpcional,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: textoOpcional,
  SMTP_PASS: textoOpcional,
  EMAIL_REMETENTE: z.string().min(3).default('BlindTrack <nao-responda@blindtrack.example>'),
  // Só fora de produção: grava cada e-mail como arquivo JSON nesta pasta (testes E2E).
  EMAIL_ARQUIVO_DIR: textoOpcional,
  // Avisos automáticos: cliente (mudança de status da OS) e técnico (etapa atribuída).
  NOTIFICACOES_EMAIL: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  UPLOAD_MAX_SIZE_MB: z.coerce.number().positive().max(50).default(10),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  TEST_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
});

export type Env = z.infer<typeof envSchema>;

function carregarEnv(): Env {
  const resultado = envSchema.safeParse(process.env);

  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    // O logger depende do env; por isso aqui usamos console.
    console.error(`Variáveis de ambiente inválidas:\n${problemas}`);
    process.exit(1);
  }

  const dados = resultado.data;

  // Nos testes, a aplicação aponta para o banco de testes, nunca para o de desenvolvimento.
  if (dados.NODE_ENV === 'test') {
    if (!dados.TEST_DATABASE_URL) {
      console.error('TEST_DATABASE_URL é obrigatória quando NODE_ENV=test');
      process.exit(1);
    }
    dados.DATABASE_URL = dados.TEST_DATABASE_URL;
  }

  return dados;
}

export const env: Env = carregarEnv();

/**
 * Chamado pelo Playwright (webServer) antes dos testes E2E:
 *   1. recria do zero o banco `blindtrack_e2e` (NUNCA o de desenvolvimento);
 *   2. aplica as migrations e roda o seed com uma senha conhecida;
 *   3. deixa a senha provisória só em quem o teste de troca obrigatória usa;
 *   4. sobe a API na porta 3100, apontando para esse banco.
 *
 * Credenciais: lê backend/.env no seu computador; no CI vêm das variáveis do workflow.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { CONTA_PROVISORIA, E2E, PASTA_EMAILS, SENHA_E2E } from './dados.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(AQUI, '../backend');
const NPX = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const arquivoEnv = path.join(BACKEND, '.env');
if (existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv); // não sobrescreve o que já existe

const base = process.env.DATABASE_URL;
if (!base) throw new Error('DATABASE_URL não definida (backend/.env ou variável de ambiente).');

const urlE2e = new URL(base);
urlE2e.pathname = `/${E2E.banco}`;
// Trava de segurança: este script apaga o banco de destino.
if (!urlE2e.pathname.endsWith('_e2e')) throw new Error(`Banco E2E inválido: ${urlE2e.pathname}`);
const DATABASE_URL = urlE2e.toString();

function log(texto) {
  console.log(`[e2e] ${texto}`);
}

// 1. Banco limpo ------------------------------------------------------------------------
log(`recriando o banco ${E2E.banco}`);
const admin = new pg.Client({ connectionString: base });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${E2E.banco}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${E2E.banco}"`);
await admin.end();

// 2. Migrations + seed ------------------------------------------------------------------
// NODE_ENV=development de propósito: com "test", o env.ts trocaria para TEST_DATABASE_URL.
const envBackend = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL,
  SEED_SENHA_INICIAL: SENHA_E2E,
  SEED_DADOS_EXEMPLO: 'true',
};
for (const args of [
  ['prisma', 'migrate', 'deploy'],
  ['prisma', 'db', 'seed'],
]) {
  log(args.join(' '));
  const r = spawnSync(NPX, args, { cwd: BACKEND, env: envBackend, stdio: 'pipe', encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`Falhou: npx ${args.join(' ')}`);
  }
}

// 3. Senha provisória só onde o teste precisa --------------------------------------------
const banco = new pg.Client({ connectionString: DATABASE_URL });
await banco.connect();
await banco.query('UPDATE usuarios SET deve_trocar_senha = (email = $1)', [CONTA_PROVISORIA]);
await banco.end();

// 4. API --------------------------------------------------------------------------------
const uploads = path.join(AQUI, '.saida', 'uploads');
mkdirSync(uploads, { recursive: true });
rmSync(PASTA_EMAILS, { recursive: true, force: true }); // caixa de saída limpa a cada execução
log(`iniciando a API em ${E2E.api}`);
const api = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
  cwd: BACKEND,
  stdio: 'inherit',
  env: {
    ...envBackend,
    PORT: String(E2E.portaApi),
    CORS_ORIGINS: E2E.front,
    LOG_LEVEL: 'error',
    UPLOAD_DIR: uploads,
    // Links dos e-mails apontam para o front do E2E; cada e-mail vira um arquivo JSON.
    APP_URL: E2E.front,
    EMAIL_ARQUIVO_DIR: PASTA_EMAILS,
    // Os testes fazem vários logins errados do mesmo IP; o bloqueio por conta continua valendo.
    LOGIN_RATE_LIMIT_MAX: '1000',
  },
});
for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => api.kill(sinal));
api.on('exit', (codigo) => process.exit(codigo ?? 0));

#!/usr/bin/env node
/**
 * Liga o ambiente de desenvolvimento inteiro com um comando (na raiz: `npm run dev`):
 *   1. confere os pré-requisitos (.env, node_modules, Docker);
 *   2. sobe o PostgreSQL (Docker Compose) e espera ficar saudável;
 *   3. aplica migrations pendentes (`prisma migrate deploy`: nunca apaga dados);
 *   4. inicia a API (3000) e o front (5173) juntos, com a saída de cada um identificada.
 * Ctrl+C encerra a API e o front; o banco continua ligado (use `npm run db:down` para parar).
 * Sem dependências: só Node.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.join(RAIZ, 'backend');
const FRONTEND = path.join(RAIZ, 'frontend');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const cor = (codigo) => (texto) => (process.stdout.isTTY ? `\x1b[${codigo}m${texto}\x1b[0m` : texto);
const azul = cor('36');
const magenta = cor('35');
const verde = cor('32');
const vermelho = cor('31');
const negrito = cor('1');

function passo(texto) {
  console.log(`${azul('▶')} ${texto}`);
}

function falhar(texto, dica) {
  console.error(`\n${vermelho('✖')} ${texto}`);
  if (dica) console.error(`  ${dica}`);
  process.exit(1);
}

/** Roda um comando até o fim, mostrando a saída. Falha com uma dica se der erro. */
function executar(comando, args, cwd, dica) {
  const r = spawnSync(comando, args, { cwd, stdio: 'inherit' });
  if (r.error) falhar(`Não foi possível executar "${comando}": ${r.error.message}`, dica);
  if (r.status !== 0) falhar(`"${comando} ${args.join(' ')}" terminou com erro (código ${r.status}).`, dica);
}

// 1. Pré-requisitos ----------------------------------------------------------------------
passo('Conferindo pré-requisitos');
for (const [pasta, nome] of [
  [BACKEND, 'backend'],
  [FRONTEND, 'frontend'],
]) {
  if (!existsSync(path.join(pasta, '.env'))) {
    falhar(
      `Falta o arquivo ${nome}/.env.`,
      `Copie o modelo: cp ${nome}/.env.example ${nome}/.env (e ajuste as senhas).`,
    );
  }
  if (!existsSync(path.join(pasta, 'node_modules'))) {
    falhar(`Dependências do ${nome} não instaladas.`, 'Rode na raiz: npm run instalar');
  }
}
if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  falhar(
    'O Docker não está respondendo.',
    'Inicie o Docker (ex.: sudo systemctl start docker) e tente de novo.',
  );
}

// 2. Banco -------------------------------------------------------------------------------
passo('Ligando o PostgreSQL (Docker) e aguardando ficar pronto');
executar(
  'docker',
  ['compose', 'up', '-d', '--wait'],
  BACKEND,
  'Veja os logs com: npm run db:logs (na pasta backend).',
);

// 3. Migrations --------------------------------------------------------------------------
passo('Aplicando migrations pendentes (não apaga dados)');
executar(NPM, ['run', '--silent', 'db:deploy'], BACKEND, 'Confira DATABASE_URL em backend/.env.');

// 4. API + front -------------------------------------------------------------------------
passo('Iniciando API e front (Ctrl+C para encerrar)\n');

const processos = [];
let encerrando = false;

function iniciar(nome, pasta, pintar) {
  const prefixo = pintar(`[${nome}]`.padEnd(7));
  // detached: cada servidor ganha o próprio grupo de processos, para o Ctrl+C derrubar
  // também os filhos (node --watch, vite) e não deixar portas ocupadas.
  const filho = spawn(NPM, ['run', 'dev'], {
    cwd: pasta,
    env: { ...process.env, FORCE_COLOR: process.stdout.isTTY ? '1' : '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  for (const fluxo of [filho.stdout, filho.stderr]) {
    let resto = '';
    fluxo.setEncoding('utf8');
    fluxo.on('data', (bloco) => {
      const linhas = (resto + bloco).split('\n');
      resto = linhas.pop() ?? '';
      for (const linha of linhas) console.log(`${prefixo} ${linha}`);
    });
  }
  filho.on('exit', (codigo, sinal) => {
    if (encerrando) return;
    console.error(
      `\n${vermelho('✖')} ${nome} parou (${sinal ?? `código ${codigo}`}). Encerrando o restante.`,
    );
    encerrar(1);
  });
  processos.push(filho);
}

function encerrar(codigo = 0) {
  if (encerrando) return;
  encerrando = true;
  for (const filho of processos) {
    if (filho.exitCode !== null) continue;
    try {
      if (process.platform === 'win32') filho.kill();
      else process.kill(-filho.pid, 'SIGTERM');
    } catch {
      /* já encerrado */
    }
  }
  console.log(`\n${verde('✔')} API e front encerrados. O banco segue ligado (npm run db:down para parar).`);
  setTimeout(() => process.exit(codigo), 500);
}

process.on('SIGINT', () => encerrar(0));
process.on('SIGTERM', () => encerrar(0));

iniciar('api', BACKEND, magenta);
iniciar('front', FRONTEND, azul);

console.log(
  `${negrito('BlindTrack')}  front: ${verde('http://localhost:5173')}   API: ${verde('http://localhost:3000/api/v1')}   docs: ${verde('http://localhost:3000/api/v1/docs')}\n`,
);

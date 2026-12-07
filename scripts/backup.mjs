#!/usr/bin/env node
/**
 * Backup do BlindTrack (na raiz: `npm run backup`).
 *
 * Gera backups/AAAA-MM-DD_HHMMSS/ com:
 *   - banco.dump      PostgreSQL inteiro (pg_dump, formato custom, comprimido);
 *   - uploads.tar.gz  documentos enviados pelos usuários (pasta UPLOAD_DIR do backend);
 *   - info.json       data, tamanhos e SHA-256 de cada arquivo (para conferir integridade).
 * O dump é validado logo depois de criado (pg_restore --list). Mantém os BACKUP_MANTER
 * backups mais recentes (padrão 14) e apaga os mais antigos.
 *
 * ⚠ Os backups contêm dados pessoais (LGPD): ficam fora do Git e devem ser copiados para um
 *   lugar seguro fora desta máquina (HD externo, nuvem com criptografia).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BACKEND = path.join(RAIZ, 'backend');

const arquivoEnv = path.join(BACKEND, '.env');
if (existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);

export const PASTA_BACKUPS = path.resolve(RAIZ, process.env.BACKUP_DIR ?? 'backups');
export const PASTA_UPLOADS = path.resolve(BACKEND, process.env.UPLOAD_DIR ?? './uploads');
const MANTER = Number(process.env.BACKUP_MANTER ?? 14);

export function falhar(texto, dica) {
  console.error(`\n✖ ${texto}`);
  if (dica) console.error(`  ${dica}`);
  process.exit(1);
}

/**
 * Roda um comando dentro do contêiner do PostgreSQL. As variáveis POSTGRES_USER/DB já
 * existem lá dentro, então nenhuma senha passa pela linha de comando.
 */
export function noPostgres(script, { entrada, saida } = {}) {
  const r = spawnSync('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c', script], {
    cwd: BACKEND,
    stdio: [entrada ?? 'ignore', saida ?? 'pipe', 'pipe'],
    encoding: saida ? undefined : 'utf8',
  });
  if (r.error) falhar(`Não foi possível executar o Docker: ${r.error.message}`);
  if (r.status !== 0) {
    falhar(
      `Comando no PostgreSQL falhou (código ${r.status}):\n${String(r.stderr).trim()}`,
      'O banco está ligado? Rode: npm run db:up',
    );
  }
  return typeof r.stdout === 'string' ? r.stdout : '';
}

function sha256(arquivo) {
  return createHash('sha256').update(readFileSync(arquivo)).digest('hex');
}

function carimbo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const tamanho = (bytes) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

/** Cria um backup completo e devolve a pasta criada. */
export function criarBackup({ motivo = 'manual', silencioso = false } = {}) {
  const log = (t) => !silencioso && console.log(t);
  const pasta = path.join(PASTA_BACKUPS, `${carimbo()}${motivo === 'manual' ? '' : `_${motivo}`}`);
  mkdirSync(pasta, { recursive: true, mode: 0o700 });

  // 1. Banco
  log('▶ Exportando o banco (pg_dump)');
  const dump = path.join(pasta, 'banco.dump');
  const fd = openSync(dump, 'w', 0o600);
  try {
    noPostgres('pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner', { saida: fd });
  } finally {
    closeSync(fd);
  }

  // 2. Validação: o pg_restore precisa conseguir ler o arquivo inteiro.
  log('▶ Validando o arquivo do banco');
  const fdLeitura = openSync(dump, 'r');
  let indice;
  try {
    indice = noPostgres('pg_restore --list', { entrada: fdLeitura });
  } finally {
    closeSync(fdLeitura);
  }
  const tabelas = (indice.match(/ TABLE DATA /g) ?? []).length;
  if (tabelas === 0) falhar('O backup do banco parece vazio (nenhuma tabela com dados).');

  // 3. Documentos enviados
  const arquivos = { 'banco.dump': { bytes: statSync(dump).size, sha256: sha256(dump) } };
  if (existsSync(PASTA_UPLOADS)) {
    log('▶ Compactando documentos enviados (uploads)');
    const tar = path.join(pasta, 'uploads.tar.gz');
    const r = spawnSync('tar', ['-czf', tar, '-C', PASTA_UPLOADS, '.'], { stdio: 'inherit' });
    if (r.status !== 0) falhar('Falha ao compactar a pasta de uploads.');
    chmodSync(tar, 0o600);
    arquivos['uploads.tar.gz'] = { bytes: statSync(tar).size, sha256: sha256(tar) };
  } else {
    log(`  (pasta de uploads ainda não existe: ${path.relative(RAIZ, PASTA_UPLOADS)}; nada a copiar)`);
  }

  writeFileSync(
    path.join(pasta, 'info.json'),
    `${JSON.stringify({ criadoEm: new Date().toISOString(), motivo, tabelasComDados: tabelas, arquivos }, null, 2)}\n`,
    { mode: 0o600 },
  );

  // 4. Retenção
  const antigos = listarBackups().slice(0, -MANTER);
  for (const antigo of antigos) rmSync(path.join(PASTA_BACKUPS, antigo), { recursive: true, force: true });

  const total = Object.values(arquivos).reduce((s, a) => s + a.bytes, 0);
  log(`\n✔ Backup criado: ${pasta}`);
  log(`  ${tabelas} tabelas, ${tamanho(total)} no total.`);
  if (antigos.length)
    log(`  ${antigos.length} backup(s) antigo(s) removido(s) (mantendo os ${MANTER} mais recentes).`);
  log('  ⚠ Contém dados pessoais: guarde uma cópia fora desta máquina, em local seguro.');
  return pasta;
}

/** Pastas de backup existentes, da mais antiga para a mais recente. */
export function listarBackups() {
  if (!existsSync(PASTA_BACKUPS)) return [];
  return readdirSync(PASTA_BACKUPS, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(path.join(PASTA_BACKUPS, e.name, 'info.json')))
    .map((e) => e.name)
    .sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  criarBackup();
}

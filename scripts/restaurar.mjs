#!/usr/bin/env node
/**
 * Restaura um backup criado por `npm run backup`.
 *
 *   npm run backup:restaurar -- <backup> [--banco <nome>] [--confirmar] [--producao]
 *
 * <backup>     nome da pasta em backups/ (ex.: 2026-12-07_190000), caminho, ou "ultimo".
 * --banco      restaura em OUTRO banco (criado do zero), sem tocar no de desenvolvimento.
 *              Útil para conferir um backup. Os uploads só são restaurados no banco principal.
 * --confirmar  sem esta opção, o script só mostra o que faria (nada é alterado).
 * --producao   usa a instalação de deploy/ e os backups de backups/producao/.
 *
 * Ao restaurar no banco principal, um backup do estado ATUAL é feito antes, automaticamente
 * (pasta *_antes-de-restaurar): dá para desfazer.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  bancoPrincipal,
  criarBackup,
  falhar,
  listarBackups,
  noPostgres,
  ONDE_ESTAO_UPLOADS,
  PASTA_BACKUPS,
  PRODUCAO,
  RAIZ,
  restaurarUploads,
} from './backup.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    banco: { type: 'string' },
    confirmar: { type: 'boolean', default: false },
    producao: { type: 'boolean', default: false },
  },
});

// --- Qual backup ----------------------------------------------------------------------
const pedido = positionals[0];
if (!pedido) {
  const lista = listarBackups();
  console.log('Uso: npm run backup:restaurar -- <backup|ultimo> [--banco <nome>] [--confirmar]\n');
  console.log(lista.length ? `Backups disponíveis:\n  ${lista.join('\n  ')}` : 'Nenhum backup encontrado.');
  process.exit(1);
}
const nome = pedido === 'ultimo' ? listarBackups().at(-1) : pedido;
if (!nome) falhar('Nenhum backup encontrado em backups/.');
const pasta = path.isAbsolute(nome) ? nome : path.join(PASTA_BACKUPS, nome);
const arquivoInfo = path.join(pasta, 'info.json');
if (!existsSync(arquivoInfo)) falhar(`Backup não encontrado: ${pasta}`);

// --- Integridade ------------------------------------------------------------------------
const info = JSON.parse(readFileSync(arquivoInfo, 'utf8'));
for (const [arquivo, { sha256 }] of Object.entries(info.arquivos)) {
  const caminho = path.join(pasta, arquivo);
  if (!existsSync(caminho)) falhar(`Arquivo do backup ausente: ${arquivo}`);
  const atual = createHash('sha256').update(readFileSync(caminho)).digest('hex');
  if (atual !== sha256) falhar(`Arquivo corrompido ou alterado: ${arquivo} (SHA-256 não confere).`);
}

// --- Destino ----------------------------------------------------------------------------
const principal = bancoPrincipal();
const ambiente = PRODUCAO ? 'PRODUÇÃO' : 'desenvolvimento';
if (info.ambiente && (info.ambiente === 'producao') !== PRODUCAO) {
  console.log(`⚠ Este backup veio do ambiente "${info.ambiente}" e vai para ${ambiente}.`);
}
const destino = values.banco ?? principal;
if (!/^[a-z][a-z0-9_]{0,62}$/.test(destino)) falhar(`Nome de banco inválido: ${destino}`);
const noPrincipal = destino === principal;
const temUploads = 'uploads.tar.gz' in info.arquivos;

console.log(
  `Backup:  ${path.relative(RAIZ, pasta)} (criado em ${new Date(info.criadoEm).toLocaleString('pt-BR')})`,
);
console.log(
  `Destino: banco "${destino}"${noPrincipal ? ` — o banco PRINCIPAL de ${ambiente}` : ' (separado)'}`,
);
if (noPrincipal) {
  console.log('Vai:     1) fazer backup do estado atual  2) APAGAR e recriar o banco a partir do backup');
  if (temUploads) console.log(`         3) substituir os documentos enviados (${ONDE_ESTAO_UPLOADS})`);
} else {
  console.log(`Vai:     apagar (se existir) e recriar o banco "${destino}" a partir do backup.`);
}

if (!values.confirmar) {
  console.log('\nNada foi alterado. Para executar, repita o comando com --confirmar.');
  if (noPrincipal && !PRODUCAO) console.log('Dica: pare a API antes (Ctrl+C no npm run dev).');
  process.exit(0);
}

// --- Execução ---------------------------------------------------------------------------
if (noPrincipal) {
  console.log('\n▶ Backup de segurança do estado atual');
  const seguranca = criarBackup({ motivo: 'antes-de-restaurar', silencioso: true });
  console.log(`  ${path.relative(RAIZ, seguranca)}`);
}

console.log(`▶ Recriando o banco "${destino}"`);
noPostgres(
  `psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 ` +
    `-c 'DROP DATABASE IF EXISTS "${destino}" WITH (FORCE)' -c 'CREATE DATABASE "${destino}"'`,
);

console.log('▶ Restaurando os dados (pg_restore)');
const fd = openSync(path.join(pasta, 'banco.dump'), 'r');
try {
  noPostgres(
    `pg_restore -U "$POSTGRES_USER" -d "${destino}" --no-owner --exit-on-error --single-transaction`,
    {
      entrada: fd,
    },
  );
} finally {
  closeSync(fd);
}

if (noPrincipal && temUploads) {
  console.log('▶ Restaurando os documentos enviados');
  restaurarUploads(path.join(pasta, 'uploads.tar.gz'));
}

console.log(`\n✔ Restauração concluída no banco "${destino}".`);
if (noPrincipal) {
  console.log(
    PRODUCAO
      ? '  Reinicie a API: (em deploy/) docker compose restart api'
      : '  Se a API estava ligada, reinicie-a (npm run dev).',
  );
}

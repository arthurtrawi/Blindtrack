/**
 * Dados compartilhados entre o preparo do ambiente E2E e os testes.
 * A senha abaixo NÃO é segredo: vale só para o banco descartável `blindtrack_e2e`,
 * recriado a cada execução.
 */
import { fileURLToPath } from 'node:url';
export const SENHA_E2E = 'SenhaE2E-BlindTrack-2026';

export const E2E = {
  banco: 'blindtrack_e2e',
  portaApi: 3100,
  portaFront: 5174,
  api: 'http://localhost:3100/api/v1',
  front: 'http://localhost:5174',
};

/** Caixa de saída do E2E: a API grava aqui cada e-mail "enviado" (EMAIL_ARQUIVO_DIR). */
export const PASTA_EMAILS = fileURLToPath(new URL('./.saida/emails', import.meta.url));

/** Única conta que começa com senha provisória (teste da troca obrigatória). */
export const CONTA_PROVISORIA = 'tecnico2@blindtrack.example';

export const CONTAS = {
  admin: { email: 'admin@blindtrack.example', nome: 'Administrador do Sistema' },
  gestor: { email: 'gestor@blindtrack.example', nome: 'Gestora de Produção' },
  atendimento: { email: 'atendimento@blindtrack.example', nome: 'Atendimento' },
  tecnico1: { email: 'tecnico1@blindtrack.example', nome: 'Técnico de Blindagem 1' },
  tecnico2: { email: CONTA_PROVISORIA, nome: 'Técnico de Blindagem 2' },
  cliente: { email: 'cliente@blindtrack.example' },
};

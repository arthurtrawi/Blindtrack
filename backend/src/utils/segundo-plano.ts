/**
 * Tarefas em segundo plano: trabalho que não deve atrasar a resposta HTTP (ex.: enviar
 * e-mail). Erros vão para o log em vez de derrubar o processo. As tarefas ficam
 * registradas para que o encerramento do servidor (e os testes) possam esperá-las.
 */
import { logger } from '../config/logger.js';

const pendentes = new Set<Promise<void>>();

export function executarEmSegundoPlano(descricao: string, tarefa: () => Promise<void>): void {
  const promessa = tarefa()
    .catch((erro: unknown) => {
      logger.error({ err: erro, tarefa: descricao }, 'Falha em tarefa em segundo plano');
    })
    .finally(() => pendentes.delete(promessa));
  pendentes.add(promessa);
}

/** Resolve quando todas as tarefas iniciadas até agora terminarem (com sucesso ou não). */
export async function aguardarTarefasEmSegundoPlano(): Promise<void> {
  while (pendentes.size > 0) {
    await Promise.allSettled([...pendentes]);
  }
}

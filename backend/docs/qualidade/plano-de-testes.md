# Plano de Testes

## 1. Objetivo

Verificar, de forma automatizada e repetível, que a API cumpre os requisitos funcionais, as
regras de negócio (RN), a segurança e a proteção de dados (LGPD) definidas em
[`docs/requisitos/`](../requisitos/).

## 2. Estratégia

| Nível               | Ferramenta                          | O que cobre                                                                                                                | Banco                                                        |
| ------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Unitário**        | Vitest                              | Funções puras: máquinas de estado, prazos, validadores (CPF/CNPJ, placa, senha), JWT, máscara de logs, tratamento de erros | Nenhum                                                       |
| **Integração**      | Vitest + Supertest                  | Requisições HTTP reais contra o app Express: rotas, middlewares, services, transações                                      | PostgreSQL 16 real (`blindtrack_test`)                       |
| **Banco**           | Vitest + Prisma                     | Restrições garantidas pelo PostgreSQL: CHECKs, índices parciais, sequence, triggers append-only                            | PostgreSQL 16 real                                           |
| **Contrato**        | Vitest + Supertest                  | Cada operação do OpenAPI existe e responde 403 exatamente para os perfis não documentados                                  | PostgreSQL 16 real                                           |
| **Front-end**       | Vitest + Testing Library + axe-core | Telas, permissões por perfil, formulários, tema e acessibilidade WCAG 2.1 A/AA (pasta `frontend/tests/`)                   | API simulada                                                 |
| **E2E**             | Playwright (Chromium)               | Sistema completo num navegador real: login, senha provisória, bloqueio, recuperação de senha, portal (pasta `e2e/`)        | PostgreSQL real (`blindtrack_e2e`, recriado a cada execução) |
| **Manual (fumaça)** | curl                                | Servidor real com os dados do seed; logs inspecionados para dados pessoais                                                 | Banco de desenvolvimento                                     |

### Decisões

- **Sem banco em memória e sem SQLite** (exigência do projeto e ADR-13). Só o PostgreSQL real exercita triggers, índices parciais, `timestamptz` e sequences.
- **Banco isolado:** com `NODE_ENV=test`, a aplicação usa `TEST_DATABASE_URL`. O `globalSetup` do Vitest aplica as migrations versionadas antes da suíte e recusa rodar se o banco de teste for o mesmo de desenvolvimento.
- **Limpeza:** cada arquivo esvazia as tabelas com `TRUNCATE` (que não dispara os triggers de linha). Os uploads de teste vão para `uploads-test/`, que é apagada ao fim da suíte.
- **Execução sequencial de arquivos** (`fileParallelism: false`), porque todos compartilham o mesmo banco.
- **E-mails:** com `NODE_ENV=test`, nada é enviado; cada e-mail vai para a caixa de saída em memória `caixaDeSaidaTeste`, e os testes aguardam as tarefas em segundo plano (`aguardarTarefasEmSegundoPlano`) antes de conferir. No E2E, a API grava os e-mails como arquivos (`EMAIL_ARQUIVO_DIR`), e o teste abre o link recebido.
- **Fábrica de dados** ([`tests/helpers/fabrica.ts`](../../tests/helpers/fabrica.ts)): cria usuários, clientes, veículos e o modelo de etapas direto pelo Prisma e gera tokens com o mesmo service da API.

## 3. Como executar

```bash
docker compose up -d          # PostgreSQL (o banco de teste é criado na 1ª subida)
npm test                      # toda a suíte
npm run test:unit             # só unitários (não precisam de banco)
npm run test:integration      # só integração
npm run test:coverage         # com cobertura (relatório HTML em coverage/index.html)

cd ../frontend && npm test    # front-end
cd .. && npm run e2e          # E2E (na raiz; só precisa do PostgreSQL no ar)
npm run verificar             # na raiz: o mesmo roteiro do CI (lint, formatação, tipos, testes, build)
```

Sem o PostgreSQL disponível, os testes que dependem do banco são **marcados como ignorados**, e não como aprovados.

## 4. Resultados (execução de 2026-12-07, após as etapas A–E2 e D1–D5)

| Métrica                                     | Resultado                                | Meta (RNF18) |
| ------------------------------------------- | ---------------------------------------- | ------------ |
| Testes do backend                           | **274 aprovados**, 1 ignorado¹, 0 falhas | —            |
| Arquivos de teste do backend                | 21 (6 unitários, 15 de integração)       | —            |
| Cobertura de linhas (total)                 | **93,62%**                               | —            |
| Cobertura de ramos (total)                  | **80,44%**                               | —            |
| Cobertura de linhas — `src/services`        | **90,41%**                               | ≥ 70% ✅     |
| Cobertura de linhas — `src/services/domain` | **98,05%**                               | —            |
| Testes do front-end                         | **152 aprovados**                        | —            |
| Testes E2E                                  | **7 cenários** em 4 arquivos             | —            |
| Tempo da suíte do backend                   | ~65–110 s (VM com 3 vCPUs)               | —            |

¹ "GET /health retorna 503 com banco indisponível" só roda quando o banco está fora do ar.

| Arquivo                                           | Testes | Foco                                                                                                  |
| ------------------------------------------------- | -----: | ----------------------------------------------------------------------------------------------------- |
| `unit/dominio.test.ts`                            |     20 | Máquinas de estado (etapa, OS, ocorrência), RN17, prazos                                              |
| `unit/documento.test.ts`                          |     17 | CPF, CNPJ numérico e alfanumérico, máscara                                                            |
| `unit/validators.test.ts`                         |     15 | Normalização e rejeição de entradas, mass assignment                                                  |
| `unit/seguranca.test.ts`                          |     11 | Rate limit, sanitização da auditoria, JWT (`alg: none`, segredo errado, expirado), máscara de logs    |
| `unit/error-handler.test.ts`                      |      7 | Tradução de erros; 500 sem vazar detalhes                                                             |
| `unit/app-error.test.ts`                          |      3 | Hierarquia de erros                                                                                   |
| `integration/openapi.test.ts`                     |     50 | Documentação × rotas reais × perfis (48 operações + 2)                                                |
| `integration/fluxo-ordem.test.ts`                 |     16 | Ciclo de vida completo de uma OS                                                                      |
| `integration/operacao.test.ts`                    |     16 | Prazos, suspensão, ocorrências, upload, modelo de etapas                                              |
| `integration/notificacoes.test.ts`                |     15 | E2: qual aviso cada transição gera, e-mail ao responsável, sem dados internos, link do portal, escape |
| `integration/bloqueio-e-senha-provisoria.test.ts` |     14 | A: bloqueio por conta, desbloqueio pelo ADMIN, troca obrigatória da senha provisória                  |
| `integration/usuarios.test.ts`                    |     12 | Gestão de usuários                                                                                    |
| `integration/apoio-front-end.test.ts`             |     10 | Fase 4c: indicadores (P1), listagem enriquecida (P2), descrição no portal (P5), responsáveis (P7)     |
| `integration/banco.test.ts`                       |     10 | Restrições do PostgreSQL                                                                              |
| `integration/clientes.test.ts`                    |     10 | Clientes e LGPD                                                                                       |
| `integration/redefinicao-senha.test.ts`           |     10 | E1: "esqueci a senha" (202 igual, uso único, validade, limite por conta, sessões encerradas)          |
| `integration/sessao-cookie.test.ts`               |     10 | Fase 4c: cookie HttpOnly, token fora do corpo, CSRF, logout, CORS com credenciais                     |
| `integration/auth.test.ts`                        |      9 | Login, `/me`, troca de senha, revogação de sessão                                                     |
| `integration/app.test.ts`                         |      8 | Infraestrutura HTTP (404, Helmet, CORS, Swagger, health)                                              |
| `integration/portal.test.ts`                      |      6 | Isolamento e lista branca do portal                                                                   |
| `integration/veiculos.test.ts`                    |      6 | Veículos, transferência de proprietário                                                               |

**E2E** (`e2e/tests/`): `autenticacao` (sem sessão vai ao login; gestor entra, vê o dashboard
e sai; senha errada recebe mensagem genérica), `senha-e-bloqueio` (troca da senha provisória;
5 senhas erradas bloqueiam e o ADMIN desbloqueia), `recuperacao-senha` (o link do e-mail cria
uma nova senha e vale uma vez só) e `portal-cliente` (o cliente só vê o próprio veículo e não
acessa o painel).

## 5. Rastreabilidade: regra de negócio → teste

| Regra            | Descrição resumida                            | Teste(s)                                                                                                                                      |
| ---------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| RN01             | Veículo pertence ao cliente da OS             | `fluxo-ordem`: "RN01: recusa abrir OS com veículo de outro cliente"                                                                           |
| RN02             | Número de OS único e gerado                   | `banco`: "gera número de OS único…"; `fluxo-ordem`: "abre a OS…"                                                                              |
| RN03             | Uma OS ativa por veículo                      | `banco` (índice parcial); `fluxo-ordem` (409); `operacao`: "cancelamento libera o veículo"                                                    |
| RN04             | Etapas copiadas do modelo                     | `fluxo-ordem`: "8 etapas copiadas"; `operacao`: "vale só para OS futuras"                                                                     |
| RN05             | OS encerrada não aceita alterações            | `fluxo-ordem`: "RN05: OS entregue não aceita…"; `dominio`                                                                                     |
| RN06             | Entregue só pela etapa ENTREGA                | `fluxo-ordem`: "OS vira ENTREGUE"; `banco` (CHECK)                                                                                            |
| RN07             | Suspender/cancelar com justificativa (gestão) | `operacao`: "Suspensão e cancelamento"                                                                                                        |
| RN08             | Status derivado das etapas                    | `dominio`: "deriva ABERTA, EM_ANDAMENTO…"; `fluxo-ordem`                                                                                      |
| RN09             | Sequência das etapas                          | `dominio`; `fluxo-ordem`: "RN09/RN10"                                                                                                         |
| RN10             | Etapa em andamento tem responsável            | `dominio`; `fluxo-ordem`; `banco` (CHECK)                                                                                                     |
| RN11             | Datas de início e conclusão                   | `fluxo-ordem`: "retomada preserva a data de início", "registrando a data de conclusão"                                                        |
| RN12             | Ocorrência impeditiva bloqueia conclusão      | `dominio`; `fluxo-ordem`: "RN12/RN23"                                                                                                         |
| RN13             | Só etapa dispensável é dispensada (gestão)    | `dominio`; `fluxo-ordem`; `operacao` (modelo)                                                                                                 |
| RN15             | Reabertura controlada                         | `dominio`; `fluxo-ordem`: "RN15: gestor reabre…"                                                                                              |
| RN16             | Técnico só altera as próprias etapas          | `dominio`; `fluxo-ordem`: "RN16"                                                                                                              |
| RN17             | Requisitos para a entrega                     | `dominio`: "Requisitos de entrega"; `fluxo-ordem`: "RN17", "documentos… liberam a entrega"                                                    |
| RN18, RN24, RN27 | Toda mudança gera histórico                   | `fluxo-ordem`: "histórico completo e imutável"; `operacao`: transições de ocorrência                                                          |
| RN19–RN22        | Regras de ocorrência                          | `dominio`; `operacao`: "Ocorrências"                                                                                                          |
| RN23, RN26       | Replanejamento com justificativa              | `fluxo-ordem`; `operacao`: "Prazos"                                                                                                           |
| RN27a–d          | Cálculo de atrasos                            | `dominio`: "Prazos"; `operacao`: "identifica OS atrasada…", "etapa atrasada"                                                                  |
| RN28             | Histórico/auditoria imutáveis                 | `banco`: "torna o histórico imutável", "auditoria imutável"                                                                                   |
| RN29             | Atomicidade (alteração + histórico)           | Coberto indiretamente: as escritas são feitas numa única `$transaction` e o teste de upload inválido confirma que nada é gravado (`operacao`) |
| RN30–RN32        | Portal do cliente                             | `portal`: isolamento (404), lista branca, nenhuma escrita (403)                                                                               |
| RN33, RN34       | Documentos e identificação de veículos        | `documento`, `validators`, `clientes`, `veiculos`, `banco`                                                                                    |
| RN36             | Inativação lógica controlada                  | `clientes`: "não inativa cliente com OS…", "inativa cliente (soft delete)…"; `usuarios`                                                       |

### Requisitos das etapas A–E2 → teste

| Requisito  | Descrição resumida                              | Teste(s)                                                                                                   |
| ---------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| RF44, RF45 | Bloqueio da conta e desbloqueio pelo ADMIN      | `bloqueio-e-senha-provisoria`; E2E `senha-e-bloqueio`                                                      |
| RF46       | Senha provisória exige troca no primeiro acesso | `bloqueio-e-senha-provisoria`; E2E `senha-e-bloqueio`                                                      |
| RF47       | Recuperação de senha por e-mail                 | `redefinicao-senha`; E2E `recuperacao-senha`                                                               |
| RF48       | Aviso ao cliente quando o status da OS muda     | `notificacoes`: "avisoParaCliente", "o cliente é avisado…", "suspender e retomar…", "pronta para entrega…" |
| RF49       | Aviso ao responsável quando recebe uma etapa    | `notificacoes`: "o técnico recebe um e-mail…", "quem atribui… a si mesmo…"                                 |
| RF52       | Tema claro/escuro                               | front-end `tests/components/Tema.test.tsx`                                                                 |

## 6. Limitações conhecidas

- **Concorrência real** (duas requisições simultâneas na mesma etapa) é protegida por atualização condicional (ADR-10), mas não há teste de carga que force a corrida.
- **Desempenho** (RNF14, p95 < 500 ms com 10 mil OS) não foi medido. Seria preciso um teste de carga com massa de dados.
- **Impressão (RF51):** conferida manualmente no navegador (pré-visualização de impressão); não há teste automatizado do layout impresso.
- **Entrega real de e-mail:** os testes conferem o conteúdo gerado, não a entrega por um provedor SMTP real (SPF/DKIM dependem do domínio de produção).

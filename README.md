# BlindTrack — Gestão e Rastreabilidade de Blindagem Automotiva

[![CI](https://github.com/arthurtrawi/Blindtrack/actions/workflows/ci.yml/badge.svg)](https://github.com/arthurtrawi/Blindtrack/actions/workflows/ci.yml)

O **BlindTrack** acompanha cada veículo blindado da entrada na oficina até a entrega ao
cliente: ordens de serviço, etapas de produção e responsáveis, prazos, ocorrências,
documentos e um histórico que não pode ser alterado.

**Principais funcionalidades**

- **Painel da oficina** (`/painel`): dashboard com a faixa "Precisa de atenção" (OS e etapas
  atrasadas, ocorrências impeditivas), ordens de serviço com etapas, prazos, ocorrências,
  documentos e linha do tempo; cadastros de clientes, veículos, usuários e modelo de etapas.
- **Portal do cliente** (`/portal`): o cliente acompanha a blindagem do próprio veículo
  (status, progresso, previsão e linha do tempo), sem ver dados internos.
- **Avisos por e-mail:** o cliente é avisado quando o status da OS muda (início, suspensão,
  retomada, pronta para entrega, entrega, cancelamento); o técnico, quando recebe uma etapa.
- **Contas:** senha provisória com troca obrigatória no primeiro acesso, bloqueio após senhas
  erradas (desbloqueio pelo ADMIN), "esqueci a senha" com link por e-mail e menu da conta.
- **Interface:** logotipo próprio, tema claro/escuro (ou o do sistema), versão para impressão
  da OS e do acompanhamento do cliente, acessibilidade WCAG 2.1 AA.

O repositório reúne os dois projetos do sistema:

| Pasta                    | Projeto                                                                   | Porta  |
| ------------------------ | ------------------------------------------------------------------------- | ------ |
| [`backend/`](backend/)   | API REST — Node.js, Express 5, TypeScript, PostgreSQL 16 e Prisma 7       | `3000` |
| [`frontend/`](frontend/) | Portal do cliente e painel administrativo — React 19, Vite e Tailwind CSS | `5173` |

> O sistema é **administrativo e de rastreabilidade**. Ele não toma decisões de engenharia,
> certificação ou conformidade legal; só registra as decisões humanas (quem aprovou, quando e
> o quê).

## Sumário

- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Instalação passo a passo](#instalação-passo-a-passo)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Executando o projeto](#executando-o-projeto)
- [Usuários de teste](#usuários-de-teste)
- [Comandos úteis](#comandos-úteis)
- [Testes e qualidade](#testes-e-qualidade)
- [Backup e restauração](#backup-e-restauração)
- [Solução de problemas](#solução-de-problemas)
- [Documentação detalhada](#documentação-detalhada)

## Arquitetura

```
 Navegador ──► frontend (Vite, :5173) ──► backend (API, :3000/api/v1) ──► PostgreSQL 16 (Docker, :5433)
                React + TypeScript         Express + Prisma                 volume persistente
```

- **Autenticação:** cookie de sessão `HttpOnly` (o token nunca fica acessível ao JavaScript),
  mais o cabeçalho anti-CSRF `X-Requested-With` nas gravações. Clientes de API também podem
  usar `Authorization: Bearer`.
- **Perfis:** `ADMIN`, `GESTOR`, `TECNICO` e `ATENDIMENTO` usam o painel (`/painel`); `CLIENTE`
  usa o portal (`/portal`), só com as próprias ordens de serviço.
- **API documentada** com OpenAPI/Swagger em `http://localhost:3000/api/v1/docs`.

## Pré-requisitos

| Ferramenta                     | Versão                                 | Verificar com            |
| ------------------------------ | -------------------------------------- | ------------------------ |
| **Node.js**                    | 22.13 ou superior (LTS 24 recomendado) | `node --version`         |
| **npm**                        | o que acompanha o Node                 | `npm --version`          |
| **Docker Engine** + Compose v2 | recente                                | `docker compose version` |
| **Git**                        | recente                                | `git --version`          |
| **OpenSSL**                    | qualquer (gera o segredo do JWT)       | `openssl version`        |

<details>
<summary>Instalação no Ubuntu/Debian</summary>

```bash
# Docker e Git
sudo apt update
sudo apt install -y docker.io docker-compose-v2 git openssl
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"   # docker sem sudo (vale a partir do próximo login)
newgrp docker

# Node.js via nvm (sem sudo)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 24
```

</details>

> **Windows:** use o [WSL 2](https://learn.microsoft.com/windows/wsl/install) com Ubuntu e o
> Docker Desktop com integração WSL; os comandos abaixo funcionam iguais dentro do WSL.

## Instalação passo a passo

### 1. Clonar o repositório

```bash
git clone https://github.com/<seu-usuario>/blindtrack.git
cd blindtrack
```

### 2. Backend: variáveis de ambiente

```bash
cd backend
cp .env.example .env
openssl rand -base64 48      # copie a saída para JWT_SECRET no .env
```

Abra o `backend/.env` e troque **todos** os valores de exemplo:

- `JWT_SECRET` — a saída do `openssl` acima (mínimo de 32 caracteres);
- `POSTGRES_PASSWORD` — uma senha para o banco, **repetida** dentro de `DATABASE_URL` e
  `TEST_DATABASE_URL` (no trecho `blindtrack:<senha>@localhost`);
- `SEED_SENHA_INICIAL` — a senha dos usuários de teste (mínimo de 12 caracteres).

Detalhes de cada variável em [Variáveis de ambiente](#variáveis-de-ambiente).

### 3. Backend: dependências e banco de dados

```bash
npm ci                       # instala as versões exatas do package-lock (gera o Prisma Client)
docker compose up -d         # sobe o PostgreSQL 16 (cria também o banco de testes)
docker compose ps            # aguarde o STATUS "healthy"
npm run db:deploy            # cria as tabelas (migrations)
npm run db:seed              # etapas padrão, usuários e dados de exemplo
cd ..
```

### 4. Frontend: variáveis e dependências

```bash
cd frontend
cp .env.example .env         # o padrão já aponta para a API local
npm ci
cd ..
```

### 5. Testes E2E (opcional)

```bash
cd e2e
npm ci
npm run navegadores          # baixa o Chromium usado pelo Playwright (uma vez só)
cd ..
```

> Atalho: `npm run instalar` (na raiz) faz os passos de dependências de backend, frontend e
> E2E de uma vez.

## Variáveis de ambiente

Os arquivos `.env` **não são versionados** (estão no `.gitignore`). Cada projeto traz um
`.env.example` com valores fictícios para copiar.

### `backend/.env`

As variáveis são validadas na inicialização: se faltar alguma ou houver valor inválido, a API
não sobe e mostra o motivo.

| Variável                                  | Obrigatória | Exemplo / padrão                                                          | Descrição                                                                                          |
| ----------------------------------------- | ----------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                | não         | `development`                                                             | `development`, `production` ou `test`                                                              |
| `PORT`                                    | não         | `3000`                                                                    | Porta HTTP da API                                                                                  |
| `LOG_LEVEL`                               | não         | `info`                                                                    | `fatal` … `trace` ou `silent`                                                                      |
| `CORS_ORIGINS`                            | sim\*       | `http://localhost:5173`                                                   | Origens do front autorizadas, separadas por vírgula                                                |
| `JWT_SECRET`                              | **sim**     | saída de `openssl rand -base64 48`                                        | Segredo de assinatura da sessão (mín. 32 caracteres)                                               |
| `JWT_EXPIRES_IN`                          | não         | `8h`                                                                      | Duração da sessão                                                                                  |
| `BCRYPT_SALT_ROUNDS`                      | não         | `12`                                                                      | Custo do hash das senhas (10 a 15)                                                                 |
| `LOGIN_RATE_LIMIT_MAX`                    | não         | `10`                                                                      | Tentativas de login falhas permitidas por IP…                                                      |
| `LOGIN_RATE_LIMIT_WINDOW_MINUTES`         | não         | `15`                                                                      | …dentro desta janela (minutos)                                                                     |
| `LOGIN_BLOQUEIO_TENTATIVAS`               | não         | `5`                                                                       | Senhas erradas seguidas que bloqueiam a conta (3 a 20)                                             |
| `LOGIN_BLOQUEIO_MINUTOS`                  | não         | `15`                                                                      | Duração do bloqueio da conta (minutos)                                                             |
| `TRUST_PROXY_HOPS`                        | não         | `1`                                                                       | Só em produção: proxies na frente da API (nginx, HTTPS)                                            |
| `APP_URL`                                 | não         | `http://localhost:5173`                                                   | Endereço do site, base dos links enviados por e-mail                                               |
| `SMTP_HOST` / `SMTP_PORT`                 | não         | — / `587`                                                                 | Servidor de e-mail. No desenvolvimento: `localhost` / `1025` (Mailpit). Sem ele, e-mails só no log |
| `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | não         | `false` / — / —                                                           | TLS direto (porta 465) e credenciais do SMTP                                                       |
| `EMAIL_REMETENTE`                         | não         | `BlindTrack <nao-responda@…>`                                             | Remetente dos e-mails                                                                              |
| `NOTIFICACOES_EMAIL`                      | não         | `true`                                                                    | Avisos por e-mail: cliente quando o status da OS muda; técnico quando recebe uma etapa             |
| `REDEFINICAO_SENHA_MINUTOS`               | não         | `30`                                                                      | Validade do link de “esqueci a senha”                                                              |
| `REDEFINICAO_SENHA_LIMITE_IP`             | não         | `5`                                                                       | Pedidos de “esqueci a senha” por IP a cada 15 min                                                  |
| `UPLOAD_DIR`                              | não         | `./uploads`                                                               | Pasta dos documentos enviados (fora do Git)                                                        |
| `UPLOAD_MAX_SIZE_MB`                      | não         | `10`                                                                      | Tamanho máximo de cada arquivo                                                                     |
| `POSTGRES_USER` / `POSTGRES_DB`           | **sim**     | `blindtrack`                                                              | Usuário e banco criados pelo Docker                                                                |
| `POSTGRES_PASSWORD`                       | **sim**     | —                                                                         | Senha do banco (a mesma usada nas URLs abaixo)                                                     |
| `POSTGRES_TEST_DB`                        | não         | `blindtrack_test`                                                         | Banco separado usado pelos testes                                                                  |
| `POSTGRES_PORT`                           | não         | `5433`                                                                    | Porta do PostgreSQL no host (só em `127.0.0.1`)                                                    |
| `DATABASE_URL`                            | **sim**     | `postgresql://blindtrack:<senha>@localhost:5433/blindtrack?schema=public` | Conexão do Prisma                                                                                  |
| `TEST_DATABASE_URL`                       | para testes | `…/blindtrack_test?schema=public`                                         | Conexão usada pelos testes de integração                                                           |
| `SEED_SENHA_INICIAL`                      | para o seed | —                                                                         | Senha inicial de todos os usuários criados pelo seed                                               |
| `SEED_DADOS_EXEMPLO`                      | não         | `false` (o `.env.example` traz `true`)                                    | Cria clientes, veículos e OS fictícios (ignorado em produção)                                      |
| `SEED_ADMIN_EMAIL`                        | não         | —                                                                         | Só em produção: e-mail do administrador criado pelo seed                                           |
| `EMAIL_ARQUIVO_DIR`                       | não         | —                                                                         | Só fora de produção: grava cada e-mail como JSON nesta pasta (usado pelos testes E2E)              |

\* Sem `CORS_ORIGINS` contendo a origem do front, o navegador bloqueia as chamadas.

### `frontend/.env`

| Variável       | Obrigatória | Padrão                         | Descrição                                      |
| -------------- | ----------- | ------------------------------ | ---------------------------------------------- |
| `VITE_API_URL` | **sim**     | `http://localhost:3000/api/v1` | URL base da API, incluindo o prefixo de versão |

> O front não guarda segredos: tudo que começa com `VITE_` vai para o código público do
> navegador. Se mudar a porta ou o endereço do front, inclua a nova origem em `CORS_ORIGINS`.

## Executando o projeto

Na raiz do repositório, **um comando** liga tudo:

```bash
npm run dev
```

Ele confere os pré-requisitos (`.env`, dependências, Docker), sobe o PostgreSQL e espera ficar
pronto, aplica migrations pendentes (nunca apaga dados) e inicia a API e o front juntos, com a
saída de cada um marcada como `[api]` ou `[front]`. Os dois recarregam ao salvar um arquivo.
**Ctrl+C** encerra a API e o front; o banco continua ligado (`npm run db:down` para parar).

<details>
<summary>Alternativa: dois terminais separados</summary>

```bash
# Terminal 1 — API (o banco precisa estar no ar: cd backend && docker compose up -d)
cd backend && npm run dev

# Terminal 2 — front-end
cd frontend && npm run dev
```

</details>

| Endereço                              | O que é                                                             |
| ------------------------------------- | ------------------------------------------------------------------- |
| <http://localhost:5173>               | Aplicação (login, portal do cliente e painel)                       |
| <http://localhost:3000/api/v1/health> | Saúde da API e do banco (`200` = tudo no ar)                        |
| <http://localhost:3000/api/v1/docs>   | Documentação interativa da API (Swagger)                            |
| <http://localhost:8025>               | Mailpit: e-mails de senha e avisos de OS (nada sai para a internet) |

Ao religar a máquina, basta rodar `npm run dev` na raiz de novo.

### Versão de produção (local)

```bash
cd backend  && npm run build && npm start       # API compilada (dist/)
cd frontend && npm run build && npm run preview # front compilado, servido em :5173
```

### Produção com Docker

A pasta [`deploy/`](deploy/) sobe o sistema inteiro em contêineres: nginx (site + proxy de
`/api`), API, migrations e PostgreSQL, com imagens enxutas, sem root e com cabeçalhos de
segurança.

```bash
cd deploy && cp .env.example .env    # preencha TODOS os valores
docker compose up -d --build         # site em http://localhost:8080
docker compose run --rm migrar npx prisma db seed   # cria só o ADMIN (senha provisória)
```

Passo a passo, HTTPS, atualização de versão e backup agendado:
[`deploy/README.md`](deploy/README.md).

## Usuários de teste

Criados pelo `npm run db:seed`. **Todos usam a senha definida em `SEED_SENHA_INICIAL`** no
`backend/.env`; nenhuma senha fica no repositório. Essa senha é **provisória**: no primeiro
acesso de cada conta, o sistema pede que se crie uma senha pessoal.

| E-mail                           | Perfil      | Área                                                |
| -------------------------------- | ----------- | --------------------------------------------------- |
| `admin@blindtrack.example`       | ADMIN       | Painel completo, incluindo usuários e configurações |
| `gestor@blindtrack.example`      | GESTOR      | Painel: operação, prazos, aprovações                |
| `tecnico1@blindtrack.example`    | TECNICO     | Painel: só as etapas sob sua responsabilidade       |
| `atendimento@blindtrack.example` | ATENDIMENTO | Painel: clientes, veículos e abertura de OS         |
| `cliente@blindtrack.example`     | CLIENTE     | Portal: acompanhamento da própria blindagem         |

> Esses usuários e os dados de exemplo só existem fora de produção. Em produção, o seed cria
> apenas o ADMIN (veja [`deploy/README.md`](deploy/README.md)).

## Comandos úteis

| Onde        | Comando                                                 | O que faz                                             |
| ----------- | ------------------------------------------------------- | ----------------------------------------------------- |
| raiz        | `npm run dev`                                           | Liga banco + API + front de uma vez                   |
| raiz        | `npm run instalar`                                      | Instala as dependências (backend, frontend, E2E)      |
| raiz        | `npm run verificar`                                     | Roda localmente as mesmas checagens do CI             |
| raiz        | `npm run verificar:backend` / `:frontend`               | As mesmas checagens, só de um dos projetos            |
| raiz        | `npm run db:up` / `db:down`                             | Sobe / para o PostgreSQL (os dados são mantidos)      |
| raiz        | `npm run db:seed`                                       | Popula os dados iniciais (pode rodar mais de uma vez) |
| raiz        | `npm run e2e`                                           | Testes E2E em navegador real (banco separado)         |
| raiz        | `npm run backup` / `backup:restaurar`                   | Backup e restauração do banco e dos documentos        |
| raiz        | `npm run backup:producao` / `backup:restaurar:producao` | O mesmo, na instalação Docker de produção             |
| `backend/`  | `npm run dev`                                           | API em modo desenvolvimento                           |
| `backend/`  | `docker compose up -d` / `down`                         | Sobe / para o PostgreSQL (os dados são mantidos)      |
| `backend/`  | `npm run db:deploy`                                     | Aplica as migrations                                  |
| `backend/`  | `npm run db:seed`                                       | Popula os dados iniciais (pode rodar mais de uma vez) |
| `backend/`  | `npm run db:studio`                                     | Abre o Prisma Studio para ver os dados                |
| `backend/`  | `npm run db:reset`                                      | ⚠️ **Apaga** o banco de desenvolvimento e recria tudo |
| `frontend/` | `npm run dev`                                           | Front em modo desenvolvimento                         |
| `frontend/` | `npm run build`                                         | Typecheck + build de produção                         |
| ambos       | `npm test`                                              | Testes automatizados                                  |
| ambos       | `npm run typecheck` / `lint` / `format`                 | Tipos, ESLint e Prettier                              |

## Testes e qualidade

```bash
cd backend  && npm test    # unitários + integração (precisa do PostgreSQL no ar; usa o banco de testes)
cd frontend && npm test    # componentes e telas (Vitest + Testing Library + axe-core)
```

Situação atual: backend com **274 testes aprovados** (1 ignorado de propósito) em 21 arquivos e
93,6% das linhas cobertas; front com **152 testes**; E2E com **7 cenários** em 4 arquivos.

- Os testes do backend usam o banco `blindtrack_test` e **nunca** tocam o de desenvolvimento.
- O front verifica acessibilidade (WCAG 2.1 AA) automaticamente nas telas principais.
- Em máquinas lentas ou VMs, rode o front com `npx vitest run --maxWorkers=1`.
- `npm run verificar` (na raiz) roda lint, formatação, tipos, testes e build dos dois projetos:
  é o mesmo roteiro do CI, bom para rodar antes de um `git push`.

### Testes E2E (navegador real)

```bash
npm run e2e                          # na raiz (ou: cd e2e && npm test)
cd e2e && npm run test:ui            # modo visual: vê o navegador clicando, passo a passo
cd e2e && npm run relatorio          # abre o relatório da última execução
```

O Playwright abre um Chromium e usa o sistema como uma pessoa: faz login, navega, troca a
senha provisória, bloqueia e desbloqueia uma conta, recupera a senha pelo link do e-mail e
confere que o cliente só vê o próprio veículo. Ele liga sozinho uma API (porta `3100`) e o front compilado (porta `5174`) sobre um
banco **separado**, `blindtrack_e2e`, recriado do zero a cada execução. Por isso:

- **nunca** altera os seus dados de desenvolvimento;
- pode rodar com o `npm run dev` ligado (portas diferentes);
- só precisa do PostgreSQL no ar (`npm run db:up`).

Se um teste falhar, a pasta `e2e/.saida/` guarda captura de tela e _trace_ (gravação passo a
passo, aberta com `npx playwright show-trace <arquivo>`).

### Integração contínua (GitHub Actions)

A cada `push` na `main` e em todo pull request, o GitHub roda
[`.github/workflows/ci.yml`](.github/workflows/ci.yml) em uma máquina limpa:

| Job      | O que verifica                                                                                                                               |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | lint, Prettier, tipos, **todos os testes com um PostgreSQL 16 real**, build, `openapi.json` em dia e vulnerabilidades altas nas dependências |
| Frontend | lint, Prettier, testes de telas e acessibilidade, build e vulnerabilidades altas nas dependências                                            |
| E2E      | roda depois dos dois anteriores: os testes do Playwright em Chromium, com API e PostgreSQL reais; se falhar, guarda o relatório na execução  |
| Docker   | valida o compose de produção, constrói as imagens da API e do site e confere que a API roda sem root e que o nginx aceita a configuração     |

O resultado aparece na aba **Actions** do GitHub e no selo no topo deste README (verde = tudo
certo). No CI, se o banco de testes não subir, a execução **falha**: ela nunca passa "verde"
com os testes de integração ignorados. Nenhum segredo real é usado; as senhas do CI são
descartáveis e existem só durante a execução.

## Backup e restauração

```bash
npm run backup                                     # cria backups/AAAA-MM-DD_HHMMSS/
npm run backup:restaurar                           # lista os backups disponíveis
npm run backup:restaurar -- ultimo                 # mostra o que faria (não altera nada)
npm run backup:restaurar -- ultimo --confirmar     # restaura de verdade
```

Cada backup tem o banco inteiro (`banco.dump`), os documentos enviados (`uploads.tar.gz`) e
um `info.json` com o SHA-256 de cada arquivo. O dump é conferido logo após ser criado. Os 14
mais recentes são mantidos (ajuste com `BACKUP_MANTER`); a pasta pode ser trocada com
`BACKUP_DIR`.

A restauração:

- só executa com `--confirmar`; sem ele, apenas descreve o que faria;
- recusa arquivos corrompidos ou alterados (o SHA-256 não confere);
- **antes** de sobrescrever o banco principal, faz sozinha um backup do estado atual
  (`*_antes-de-restaurar`), para dar para desfazer;
- com `--banco <nome>`, restaura em um banco separado, sem tocar no principal. É a forma
  segura de conferir se um backup está bom.

> ⚠️ Os backups contêm **dados pessoais** (LGPD). A pasta `backups/` fica fora do Git e só o
> seu usuário consegue ler os arquivos. Guarde uma cópia fora desta máquina (HD externo ou
> nuvem com criptografia): um backup no mesmo disco não protege contra a perda do disco.

## Solução de problemas

| Sintoma                                      | Causa provável e solução                                                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| API não sobe e lista variáveis inválidas     | `backend/.env` incompleto: compare com o `.env.example`.                                                                                         |
| `/health` responde `503` / `database: down`  | Banco parado: `cd backend && docker compose up -d`. Confira a senha e a porta em `DATABASE_URL`.                                                 |
| `permission denied` ao usar o Docker         | Usuário fora do grupo `docker`: `sudo usermod -aG docker $USER` e faça login de novo.                                                            |
| Porta `5173` ou `3000` em uso                | Outro processo usa a porta. A `5173` é fixa porque é a origem autorizada no CORS.                                                                |
| Erro de CORS no console do navegador         | A origem do front não está em `CORS_ORIGINS` (backend) ou `VITE_API_URL` aponta para o lugar errado.                                             |
| Login recusado com “muitas tentativas”       | Limite de tentativas falhas: espere a janela (padrão de 15 min) ou ajuste `LOGIN_RATE_LIMIT_*`.                                                  |
| “Esqueci a senha” não chega no e-mail        | No desenvolvimento, abra o Mailpit (<http://localhost:8025>). Sem `SMTP_HOST` no `backend/.env`, o link aparece no log da API.                   |
| Senha certa, mas “E-mail ou senha inválidos” | A conta foi bloqueada após senhas erradas: espere 15 min ou peça ao ADMIN “Desbloquear” em Usuários.                                             |
| Ao entrar, abre a tela “Crie a sua senha”    | A senha é provisória (conta nova ou redefinida pelo ADMIN): crie uma senha pessoal para continuar.                                               |
| Cliente ou técnico não recebe os avisos      | Confira `NOTIFICACOES_EMAIL=true` e o e-mail cadastrado; no desenvolvimento, veja o Mailpit. Quem atribui uma etapa a si mesmo não recebe aviso. |
| Login como cliente não mostra nenhuma OS     | O seed rodou com `SEED_DADOS_EXEMPLO=false`: mude para `true` e rode `npm run db:seed` de novo.                                                  |

## Documentação detalhada

- [backend/README.md](backend/README.md) — API: endpoints, regras de negócio, segurança e testes.
- [backend/docs/](backend/docs/) — requisitos, casos de uso, modelagem, diagramas e evidências.
- [backend/docs/api/openapi.json](backend/docs/api/openapi.json) — especificação OpenAPI (Postman/Insomnia).
- [frontend/README.md](frontend/README.md) — front-end: estrutura, autenticação, tema, impressão e qualidade.
- [frontend/docs/fase-1-planejamento.md](frontend/docs/fase-1-planejamento.md) — planejamento original de telas, rotas e acessibilidade (documento histórico).
- [deploy/README.md](deploy/README.md) — instalação de produção com Docker, HTTPS, e-mail e backup.
- [backend/DOCUMENTACAO_IA.md](backend/DOCUMENTACAO_IA.md) — como a IA foi usada no desenvolvimento.
- [HISTORICO_DESENVOLVIMENTO.md](HISTORICO_DESENVOLVIMENTO.md) — registro cronológico de todas as interações com a IA (prompts, respostas e resultados).

---

Projeto acadêmico desenvolvido em fases, com apoio de IA.

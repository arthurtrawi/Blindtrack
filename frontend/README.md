# BlindTrack — Front-end

Interface web do **BlindTrack** (gestão e rastreabilidade de blindagem automotiva). É uma SPA
em React que consome a API REST da pasta [`../backend/`](../backend/) e reúne duas áreas:

- **Portal do cliente** (`/portal`): o cliente acompanha a blindagem do próprio veículo.
- **Painel administrativo** (`/painel`): a oficina opera ordens de serviço, cadastros e
  configurações, com ações filtradas por perfil (ADMIN, GESTOR, TECNICO, ATENDIMENTO).

A instalação completa (banco, API e front juntos com `npm run dev`) está no
[README da raiz](../README.md). O planejamento original das telas está em
[docs/fase-1-planejamento.md](docs/fase-1-planejamento.md) (documento histórico).

## Funcionalidades

**Acesso e conta**

- Login com painel da marca; "Esqueci a senha" (`/esqueci-senha`) e redefinição pelo link do
  e-mail (`/redefinir-senha`).
- Senha provisória: quem entra com uma senha criada pelo ADMIN ou pelo seed vai direto para
  "Crie a sua senha" e só continua depois de trocá-la.
- Menu da conta: dados do usuário, trocar senha, tema (do sistema, claro ou escuro) e sair.

**Portal do cliente**

- Cabeçalho único do veículo: modelo, placa mascarada (com botão para mostrar), status em
  destaque, barra de progresso na cor do status, etapa atual, previsão e última atualização.
- Seletor de veículo só quando o cliente tem mais de uma OS.
- Linha do tempo da blindagem com mensagens padronizadas, ocorrências e documentos liberados.
- "Imprimir acompanhamento".

**Painel administrativo**

- Dashboard com a faixa "Precisa de atenção" (atrasos e ocorrências impeditivas, por
  gravidade) e a visão geral por status.
- Ordens de serviço: filtros na URL, ordenação, paginação; detalhe com etapas, ocorrências,
  documentos e histórico, ações em menu e botão "Imprimir".
- Clientes, veículos, usuários (inclusive desbloquear conta) e modelo de etapas.

**Interface**

- Logotipo próprio (`components/marca/`), o mesmo desenho do favicon.
- **Modo escuro:** classe `escuro` no `<html>`, que remapeia as cores da paleta só na tela
  (`@media screen`); a impressão sai sempre clara. O `public/tema.js` aplica o tema antes da
  primeira pintura (sem "piscar" e compatível com a CSP).
- **Impressão:** `@media print` esconde menus, botões e abas e mostra um cabeçalho com o logo
  (`CabecalhoImpressao`).

## Tecnologias

| Camada      | Tecnologia                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------- |
| Base        | React 19, TypeScript 5.9 (`strict`), Vite 8                                                       |
| Estilo      | Tailwind CSS 4 (tokens no `@theme` de `src/styles/globals.css`; tema escuro em `tema-escuro.css`) |
| Rotas       | React Router DOM 7                                                                                |
| Ícones      | Lucide React                                                                                      |
| Formulários | React Hook Form + Zod                                                                             |
| Datas       | date-fns                                                                                          |
| HTTP        | Fetch API, centralizada em `src/services/api.ts`                                                  |
| Testes      | Vitest + React Testing Library + jsdom + axe-core                                                 |

> **React Router DOM:** o pacote `react-router-dom` está na 7.x (é a mesma biblioteca do
> `react-router`, com o nome antigo). **TypeScript 5.9:** o `typescript-eslint` ainda não
> suporta o TypeScript 7.

## Execução isolada

O jeito recomendado é `npm run dev` na raiz do repositório. Para rodar só o front (com a API já
no ar e `http://localhost:5173` em `CORS_ORIGINS` do backend):

```bash
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:3000/api/v1
npm ci
npm run dev                 # http://localhost:5173
```

A página inicial (e `/status`) mostra o **diagnóstico da conexão** com dados reais do
`GET /health`. Se aparecer "Não foi possível conectar ao servidor", confira se a API está no
ar e se o `VITE_API_URL` está correto.

### Como testar

Entre em <http://localhost:5173> com um usuário do seed do backend (senha em
`SEED_SENHA_INICIAL`; no primeiro acesso, o sistema pede uma senha pessoal):

| E-mail                                                                | Vai para  |
| --------------------------------------------------------------------- | --------- |
| `cliente@blindtrack.example`                                          | `/portal` |
| `gestor@blindtrack.example`, `tecnico1@…`, `atendimento@…`, `admin@…` | `/painel` |

Logado como cliente, abra `/painel` (e vice-versa): aparece "Acesso negado". Os e-mails de
senha e os avisos de OS chegam ao Mailpit (<http://localhost:8025>).

## Configuração

| Variável       | Exemplo                        | Descrição                                |
| -------------- | ------------------------------ | ---------------------------------------- |
| `VITE_API_URL` | `http://localhost:3000/api/v1` | URL base da API, com o prefixo de versão |

O front não guarda segredos: tudo que começa com `VITE_` vai para o JavaScript público.

## Autenticação e dados no navegador

A sessão usa um **cookie HttpOnly** definido pelo backend (`bt_sessao`, SameSite=Strict):

- o JavaScript **nunca** vê o token, então um XSS não consegue roubá-lo;
- todas as chamadas usam `credentials: 'include'` e o cabeçalho `X-Requested-With: BlindTrack`,
  que o backend exige em escritas via cookie (proteção contra CSRF);
- um 401 em qualquer chamada avisa o `AuthContext`, que encerra a sessão; enquanto o
  `/auth/me` indicar `deveTrocarSenha`, o `ProtectedRoute` só libera a tela de troca de senha;
- a senha só existe no estado do formulário. O **único** dado gravado no `localStorage` é a
  preferência de tema (`bt-tema`: `claro` ou `escuro`; sem valor = segue o sistema). Token e
  dados pessoais nunca vão para lá.

A autorização real é do backend. As rotas protegidas do React só organizam a navegação.

## Estrutura

```
src/
├── components/
│   ├── ui/          Botão, cartão, badge, alerta, esqueletos, modal, abas, menu suspenso…
│   ├── layout/      AdminLayout, PortalLayout, TelaAutenticacao, MenuUsuario, PageHeader
│   ├── marca/       Logo, SimboloLogo, CabecalhoImpressao
│   ├── dashboard/   ResumoBlindagem, seletor de veículo, ocorrências e documentos do portal
│   ├── ordem/       etapas, ocorrências e documentos da OS no painel
│   ├── timeline/    linha do tempo (portal) e histórico (painel)
│   ├── forms/       formulários e diálogos (cliente, veículo, usuário, OS, justificativa)
│   ├── status/      badges de status e atraso
│   └── erros/       limite de erro (tela de recuperação)
├── contexts/        AuthContext e ToastContext
├── hooks/           useApi, useAuth, usePermissao, useFiltrosNaUrl, useTema, useTituloPagina, useToast
├── pages/           auth/, cliente/, admin/, erros/, sistema/
├── routes/          AppRoutes, ProtectedRoute, RoleRoute
├── services/        api.ts (único ponto de fetch) + um serviço por domínio
├── styles/          globals.css (tokens, tema, impressão) e tema-escuro.css
├── types/           contratos da API, conferidos no backend
└── utils/           formatação, status, progresso, permissões
public/              favicon.svg e tema.js (tema antes da primeira pintura)
tests/               Vitest + Testing Library
```

## Comandos

| Comando                                                     | Descrição                                      |
| ----------------------------------------------------------- | ---------------------------------------------- |
| `npm run dev`                                               | Servidor de desenvolvimento (porta 5173, fixa) |
| `npm run build`                                             | Typecheck + build de produção em `dist/`       |
| `npm run preview`                                           | Serve o build de produção                      |
| `npm test` / `npm run test:watch` / `npm run test:coverage` | Testes                                         |
| `npm run typecheck` / `lint` / `format` / `format:check`    | Qualidade                                      |

## Qualidade

- **Testes** (Vitest + Testing Library, **152 testes**): login, logout, sessão expirada, senha
  provisória, bloqueio, recuperação de senha, rotas protegidas por perfil, portal, timeline,
  dashboard, filtros, formulários, ações de status, permissões, menu suspenso e tema. Em
  `tests/qualidade/`, o **axe-core** verifica as regras WCAG 2.1 A/AA nas telas principais.
- **Testes E2E** (Playwright, pasta [`../e2e/`](../e2e/)): o sistema completo num navegador
  real. Veja o [README da raiz](../README.md#testes-e2e-navegador-real).
- **Acessibilidade:** título da aba por tela; foco no conteúdo ao trocar de tela; "Pular para o
  conteúdo"; modais com foco preso e Esc; menus no padrão WAI-ARIA (setas, Home/End, Esc; o
  tema como `menuitemradio`); status sempre com texto e ícone; avisos em `aria-live`;
  `prefers-reduced-motion` respeitado.
- **Erros:** falhas de API mostram mensagem e "Tentar novamente"; um erro inesperado de
  renderização mostra uma tela de recuperação (nunca tela em branco).
- **Desempenho:** cada tela é baixada sob demanda (o cliente não baixa o código do painel);
  `date-fns` importado por função.
- **Validação no navegador real** (Chromium) em 360×800, 768×1024, 1366×768 e 1920×1080: sem
  rolagem horizontal, axe sem violações e navegação só pelo teclado.

Em VMs sobrecarregadas, rode `npx vitest run --maxWorkers=1` (é o que o `npm run verificar` da
raiz usa); com mais workers, a disputa de CPU gera falsos estouros de tempo.

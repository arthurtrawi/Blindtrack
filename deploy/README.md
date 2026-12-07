# BlindTrack — instalação de produção (Docker)

Esta pasta sobe o sistema inteiro em contêineres. É o mesmo código do desenvolvimento,
compilado e endurecido para uso real.

```text
navegador ──► web (nginx :8080) ──► /api/* ──► api (Node :3000) ──► postgres
                 └─ site compilado (React)
```

| Serviço    | Imagem                       | O que faz                                                                |
| ---------- | ---------------------------- | ------------------------------------------------------------------------ |
| `web`      | `blindtrack-web`             | Entrega o site e repassa `/api` para a API. **Único com porta exposta.** |
| `api`      | `blindtrack-api`             | API Node, sem root e com o sistema de arquivos somente leitura           |
| `migrar`   | `blindtrack-api-ferramentas` | Aplica as migrations e termina; a API só sobe depois dele                |
| `postgres` | `postgres:16-alpine`         | Banco de dados, acessível só pela rede interna dos contêineres           |

Site e API ficam no **mesmo endereço** (`/` e `/api/v1`): não há CORS, e o cookie de
sessão pertence ao próprio site.

## 1. Primeira instalação

Pré-requisitos: Docker Engine e Docker Compose v2 no servidor.

```bash
cd deploy
cp .env.example .env
nano .env                     # troque TODOS os valores (veja abaixo)
docker compose up -d --build  # constrói as imagens e sobe tudo
docker compose ps             # aguarde api e web como "healthy"
```

Gere senhas e segredos aleatórios, nunca reaproveite os do desenvolvimento:

```bash
openssl rand -base64 48       # use para POSTGRES_PASSWORD e JWT_SECRET
```

### Criar o administrador (uma vez)

```bash
docker compose run --rm migrar npx prisma db seed
```

Em produção, o seed cria **apenas** as etapas padrão e o administrador (`SEED_ADMIN_EMAIL`),
com a senha `SEED_SENHA_INICIAL` marcada como **provisória**: no primeiro acesso, o sistema
obriga a criar uma senha pessoal. Nenhum usuário ou dado de exemplo é criado. Depois disso,
o ADMIN cadastra as demais pessoas pelo painel (cada uma também com senha provisória), e
`SEED_SENHA_INICIAL` pode ser apagado do `.env`.

Abra <http://localhost:8080> no próprio servidor (ou pelo proxy HTTPS, abaixo).

### E-mail (obrigatório para "esqueci a senha")

O sistema envia e-mails: link de redefinição de senha, aviso de senha alterada e os avisos
automáticos (cliente quando o status da OS muda; técnico quando recebe uma etapa — para
desligar estes, use `NOTIFICACOES_EMAIL=false`). Preencha
`SMTP_*` e `EMAIL_REMETENTE` no `.env` com os dados do seu provedor (Google Workspace,
Microsoft 365, Amazon SES, Brevo etc.) e `APP_URL` com o endereço público do site (os links
dos e-mails apontam para ele). Sem `SMTP_HOST`, nenhum e-mail sai e a API registra um aviso
no log. Para o remetente não cair no spam, configure SPF e DKIM do domínio no provedor.

## 2. HTTPS (obrigatório com dados reais)

Em produção o cookie de sessão é `Secure`: o navegador só o envia por HTTPS (a exceção é
`localhost`, para testes no próprio servidor). Por isso, o `web` escuta por padrão só em
`127.0.0.1`, e o acesso pela rede deve passar por um proxy com certificado, por exemplo o
[Caddy](https://caddyserver.com/), que obtém e renova o certificado sozinho:

```text
# /etc/caddy/Caddyfile
blindtrack.suaempresa.com.br {
    reverse_proxy 127.0.0.1:8080
}
```

Com um proxy na frente, ajuste no `.env`: `TRUST_PROXY_HOPS=2` (proxy HTTPS + nginx). Isso
faz o rate limit e a auditoria enxergarem o IP real de quem acessa.

## 3. Atualizar para uma nova versão

```bash
git pull
npm run backup:producao          # na raiz do repositório: backup antes de atualizar
cd deploy
docker compose up -d --build     # reconstrói; o "migrar" aplica as migrations novas
docker image prune -f            # remove imagens antigas
```

## 4. Backup e restauração

Os mesmos scripts do desenvolvimento, com `--producao` (rode na raiz do repositório):

```bash
npm run backup:producao                                      # backups/producao/AAAA-MM-DD_HHMMSS/
npm run backup:restaurar:producao -- ultimo                  # mostra o que faria
npm run backup:restaurar:producao -- ultimo --banco conferir # restaura em um banco à parte
npm run backup:restaurar:producao -- ultimo --confirmar      # restaura de verdade
```

O backup inclui o banco e os documentos do volume `uploads`. A restauração no banco
principal faz antes, sozinha, um backup do estado atual. Agende o backup diário no `cron`
do servidor e copie `backups/producao/` para fora da máquina:

```text
# crontab -e   (todo dia às 02:30)
30 2 * * * cd /caminho/para/blindtrack && npm run --silent backup:producao >> /var/log/blindtrack-backup.log 2>&1
```

## 5. Operação do dia a dia

```bash
docker compose ps                    # situação e saúde dos serviços
docker compose logs -f api           # logs da API (JSON, um evento por linha)
docker compose restart api           # reinicia só a API
docker compose down                  # para tudo (os dados ficam nos volumes)
```

> ⚠️ `docker compose down -v` **apaga os volumes**: o banco e os documentos enviados. Só use
> com um backup conferido em mãos.

## Segurança aplicada

- Imagens multi-stage: a imagem final da API não tem compilador, código-fonte TypeScript nem
  dependências de desenvolvimento.
- Todos os serviços da aplicação rodam **sem root**, com `no-new-privileges` e sem
  _capabilities_ do Linux; a API tem o sistema de arquivos somente leitura (exceto o volume
  de documentos e `/tmp`).
- O banco não tem porta exposta; o `web` escuta só em `127.0.0.1` por padrão.
- `.env`, `uploads/` e backups nunca entram nas imagens (`.dockerignore`) nem no Git.
- nginx com cabeçalhos de segurança (CSP restritiva, `X-Frame-Options`, `nosniff`,
  `Referrer-Policy`) e sem exibir a versão; a API mantém os do `helmet`.
- _Healthchecks_ em `postgres`, `api` e `web`: a ordem de subida respeita a saúde de cada um.

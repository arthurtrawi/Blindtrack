# =========================================================================================
# Imagem de produção da API BlindTrack (multi-stage).
#
#   producao     imagem final: só dist/ + dependências de produção, usuário sem privilégios
#   ferramentas  tem o Prisma CLI e o tsx: aplica migrations e roda o seed (uso pontual)
#
# Build (na pasta backend/):  docker build -t blindtrack-api .
# =========================================================================================
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# --- Dependências completas (inclui as de desenvolvimento, para compilar) -----------------
FROM base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# O "prisma generate" (postinstall) só lê o schema; a URL abaixo é fictícia e não é usada.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm ci

# --- Compilação TypeScript -> JavaScript --------------------------------------------------
FROM deps AS build
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# --- Ferramentas: migrations e seed --------------------------------------------------------
FROM build AS ferramentas
ENV NODE_ENV=production
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Produção ------------------------------------------------------------------------------
FROM base AS producao
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOAD_DIR=/app/uploads
COPY package.json package-lock.json ./
# --ignore-scripts: o Prisma Client já veio compilado em dist/; o bcrypt usa binário pronto.
# --omit=optional: o @prisma/client declara o CLI "prisma" e o "typescript" como peers
# opcionais, e o npm os instalaria. Em runtime nenhum dos dois é usado (as migrations rodam
# no estágio "ferramentas"). O único outro opcional é o pg-cloudflare (só Cloudflare Workers).
RUN npm ci --omit=dev --omit=optional --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
# A pasta de documentos é um volume; o usuário "node" (não root) precisa escrever nela.
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/src/server.js"]

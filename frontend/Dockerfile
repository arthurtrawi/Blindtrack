# =========================================================================================
# Imagem de produção do front BlindTrack: build com Node, entrega com nginx (sem root).
#
# Build (na pasta frontend/):  docker build -t blindtrack-web .
# Por padrão a API é acessada no mesmo endereço do site (/api/v1), via proxy do nginx.
# =========================================================================================
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false NPM_CONFIG_AUDIT=false
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Relativa = mesmo endereço do site. Para uma API em outro domínio, passe a URL completa.
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=${VITE_API_URL}
# Typecheck + build de produção
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine AS producao
ENV API_UPSTREAM=http://api:3000
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/seguranca.conf /etc/nginx/snippets/seguranca.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1

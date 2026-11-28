# Monolito: una sola imagen con la API (Express) y el frontend estático que ésta sirve en "/".
# Build desde la raíz del repositorio:  docker build -t agencia-vehiculos .

# ---- Etapa 1: dependencias de producción ----
FROM node:22-alpine AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Etapa 2: imagen final ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000
RUN apk add --no-cache tini
WORKDIR /app

# La API resuelve el frontend como ../../frontend desde backend/src, por eso se conserva esta estructura.
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY backend/package.json ./backend/
COPY backend/src ./backend/src
COPY backend/sql ./backend/sql
COPY backend/scripts ./backend/scripts
COPY frontend ./frontend
COPY docker/entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh && chown -R node:node /app

USER node
WORKDIR /app/backend
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1

# tini reenvía las señales (SIGTERM) a Node para apagados limpios.
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]

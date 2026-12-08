FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
EXPOSE 8025
# Saúde para o Docker (e para o `docker ps`): 503 = caixa sem conexão.
HEALTHCHECK --interval=60s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8025/saude >/dev/null 2>&1 || exit 1
CMD ["node", "server.js"]

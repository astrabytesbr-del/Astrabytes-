FROM node:22-alpine
WORKDIR /app
COPY package.json server.js push.js ./
ENV DATA_DIR=/app/data
VOLUME ["/app/data"]
EXPOSE 8090
# 503 em /saude = WhatsApp fora do ar (aparece como "unhealthy" no docker ps).
HEALTHCHECK --interval=60s --timeout=8s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8090/saude >/dev/null 2>&1 || exit 1
CMD ["node", "server.js"]

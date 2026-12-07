# Imagem de produção do Tabuleiro do caos: um processo Node serve a página, os arquivos do cliente e o
# WebSocket das salas. Sem etapa de build: o cliente roda como módulos ES direto do disco.
FROM node:24-alpine
RUN apk add --no-cache tini
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY client ./client
COPY shared ./shared
COPY server ./server
USER node
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server/index.js"]

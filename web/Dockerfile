FROM node:22-alpine
WORKDIR /app
COPY brand.json ./brand.json
COPY web ./web
# /api/plugins lê os plugins direto de mod/src/pandacordplugins: sem essa
# cópia o endpoint devolvia 502 dentro da imagem.
COPY mod/src/pandacordplugins ./mod/src/pandacordplugins
ENV NODE_ENV=production PORT=3000
WORKDIR /app/web
RUN corepack enable && corepack prepare pnpm@12.18.0 --activate \
    && pnpm install --frozen-lockfile \
    && pnpm build
EXPOSE 3000
USER node
RUN mkdir -p data && chown -R node:node data
CMD ["node", "dist-server/server.js"]

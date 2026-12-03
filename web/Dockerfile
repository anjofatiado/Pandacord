FROM node:22-alpine
WORKDIR /app
COPY brand.json ./brand.json
COPY web ./web
ENV NODE_ENV=production PORT=3000
WORKDIR /app/web
EXPOSE 3000
USER node
RUN mkdir -p data && chown -R node:node data
CMD ["node", "server.mjs"]

FROM node:24-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json astro.config.mjs lexicons.json ./
COPY lexicons ./lexicons
COPY schemas ./schemas
COPY public ./public
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine

WORKDIR /app
COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
CMD ["node", "dist/server/entry.mjs"]

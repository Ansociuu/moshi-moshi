# Multi-stage Dockerfile for Moshi Moshi 2.0 (Node 24 LTS + Prisma 6)
FROM node:24-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY prisma ./prisma
COPY tsconfig.json tsconfig.typecheck.json ./
COPY src ./src

# Dummy URLs only used during static prisma client codegen at image build time
ENV DATABASE_URL="postgresql://build:build@localhost:5432/moshi_moshi"
ENV DATABASE_URL_UNPOOLED="postgresql://build:build@localhost:5432/moshi_moshi"

RUN npx prisma generate && npm run build

FROM node:24-slim AS runner

WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist

USER node

EXPOSE 3000

CMD ["node", "dist/main.js"]

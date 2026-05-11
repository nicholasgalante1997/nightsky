FROM oven/bun:1.3-slim AS builder
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
RUN bun install --frozen-lockfile
COPY apps/web/src ./apps/web/src
COPY apps/web/index.html ./apps/web/
COPY apps/web/tsconfig.json ./apps/web/
COPY apps/web/vite.config.ts ./apps/web/
WORKDIR /app/apps/web
RUN bun run build

FROM oven/bun:1.3-slim
RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
RUN bun install --production --frozen-lockfile
COPY --from=builder /app/apps/web/dist ./dist
COPY --from=builder /app/apps/web/src/server ./apps/web/src/server
EXPOSE 4243
ENV NODE_ENV=production
ENV MONOLOGUE_WEB_HOST=0.0.0.0
ENV MONOLOGUE_STATIC_DIR=/app/dist
CMD ["bun", "apps/web/src/server/index.ts"]

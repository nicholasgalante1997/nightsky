# SPEC-14: Deployment

## Context

Monologue runs on self-hosted hardware (DGX Spark or Raspberry Pi) accessed via Tailscale.
This spec delivers two deployment paths: Docker Compose (three containers — one per service)
and systemd units (for bare-metal installs). Both paths produce a single stable entry point on
`:4243`. Cloudflare Tunnel or Tailscale handles external access; this spec does not configure
either — it stops at the container boundary.

## Prerequisites

- SPEC-13 complete (all services fully implemented and styled, `vite build` produces `dist/`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/auth/Dockerfile` | Multi-stage Rust build → stripped release binary |
| `apps/casts/Dockerfile` | Multi-stage Rust build → stripped release binary |
| `apps/web/Dockerfile` | Bun build (Vite) + Bun.serve() runtime |
| `docker-compose.yml` | Three-service compose file |
| `deploy/auth.service` | systemd unit for auth service |
| `deploy/casts.service` | systemd unit for casts service |
| `deploy/web.service` | systemd unit for web / BFF |
| `.env.example` | Updated at repo root with `NODE_ENV=production` |

## Content Specification

### `apps/auth/Dockerfile`

```dockerfile
FROM rust:1.87-slim AS builder
WORKDIR /app
COPY Cargo.toml .
COPY src ./src
COPY migrations ./migrations
RUN cargo build --release && strip target/release/monologue-auth

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates sqlite3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/monologue-auth .
COPY migrations ./migrations
EXPOSE 4241
CMD ["./monologue-auth"]
```

### `apps/casts/Dockerfile`

```dockerfile
FROM rust:1.87-slim AS builder
WORKDIR /app
COPY Cargo.toml .
COPY src ./src
COPY migrations ./migrations
RUN cargo build --release && strip target/release/monologue-casts

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates sqlite3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/monologue-casts .
COPY migrations ./migrations
EXPOSE 4242
CMD ["./monologue-casts"]
```

### `apps/web/Dockerfile`

```dockerfile
FROM oven/bun:1.3-slim AS builder
WORKDIR /app
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1.3-slim
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/server ./src/server
COPY --from=builder /app/package.json .
EXPOSE 4243
ENV NODE_ENV=production
CMD ["bun", "src/server/index.ts"]
```

### `docker-compose.yml`

```yaml
name: monologue

services:
  auth:
    build:
      context: ./apps/auth
      dockerfile: Dockerfile
    environment:
      MONOLOGUE_USERNAME: ${MONOLOGUE_USERNAME}
      MONOLOGUE_PASSWORD_HASH: ${MONOLOGUE_PASSWORD_HASH}
      MONOLOGUE_JWT_SECRET: ${MONOLOGUE_JWT_SECRET}
      MONOLOGUE_JWT_TTL_DAYS: ${MONOLOGUE_JWT_TTL_DAYS:-30}
      MONOLOGUE_AUTH_DB_PATH: /data/auth.db
      MONOLOGUE_AUTH_PORT: "4241"
      RUST_LOG: info
    volumes:
      - auth_data:/data
    networks:
      - internal
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:4241/health"]
      interval: 30s
      timeout: 5s
      retries: 3

  casts:
    build:
      context: ./apps/casts
      dockerfile: Dockerfile
    environment:
      MONOLOGUE_CASTS_DB_PATH: /data/casts.db
      MONOLOGUE_CASTS_PORT: "4242"
      RUST_LOG: info
    volumes:
      - casts_data:/data
    networks:
      - internal
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:4242/health"]
      interval: 30s
      timeout: 5s
      retries: 3

  web:
    build:
      context: ./apps/web
      dockerfile: Dockerfile
    environment:
      MONOLOGUE_JWT_SECRET: ${MONOLOGUE_JWT_SECRET}
      MONOLOGUE_AUTH_URL: http://auth:4241
      MONOLOGUE_CASTS_URL: http://casts:4242
      MONOLOGUE_WEB_PORT: "4243"
      MONOLOGUE_STATIC_DIR: /app/dist
      NODE_ENV: production
    ports:
      - "4243:4243"
    networks:
      - internal
    depends_on:
      auth:
        condition: service_healthy
      casts:
        condition: service_healthy
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:4243/health"]
      interval: 30s
      timeout: 5s
      retries: 3

volumes:
  auth_data:
  casts_data:

networks:
  internal:
    driver: bridge
```

> In Docker Compose, services communicate via the `internal` bridge network by service name
> (e.g., `http://auth:4241`). The BFF's `MONOLOGUE_AUTH_URL` and `MONOLOGUE_CASTS_URL` use
> these names — not `127.0.0.1`. Only `:4243` is exposed to the host.

### `deploy/auth.service`

```ini
[Unit]
Description=Monologue Auth Service
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/monologue/auth
EnvironmentFile=/opt/monologue/auth/.env
ExecStart=/opt/monologue/auth/monologue-auth
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### `deploy/casts.service`

```ini
[Unit]
Description=Monologue Casts Service
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/monologue/casts
EnvironmentFile=/opt/monologue/casts/.env
ExecStart=/opt/monologue/casts/monologue-casts
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### `deploy/web.service`

```ini
[Unit]
Description=Monologue Web / BFF
After=network.target monologue-auth.service monologue-casts.service

[Service]
Type=simple
WorkingDirectory=/opt/monologue/web
EnvironmentFile=/opt/monologue/web/.env
ExecStart=/usr/local/bin/bun src/server/index.ts
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### Deployment runbook (Docker Compose)

```bash
# 1. Copy .env.example to .env and fill in values
cp .env.example .env
$EDITOR .env

# 2. Build all images
docker compose build

# 3. Start services (detached)
docker compose up -d

# 4. Verify all health checks pass
docker compose ps

# 5. Tail logs
docker compose logs -f
```

## Acceptance Criteria

- [ ] `docker compose build` exits 0 for all three services
- [ ] `docker compose up -d` starts all three containers
- [ ] `curl -f http://localhost:4243/health` returns 200 after `docker compose up -d`
- [ ] `curl -f http://localhost:4243/api/auth/login` with valid credentials returns JWT
- [ ] Auth and casts services are NOT reachable directly from the host (no `ports:` mapped for auth/casts)
- [ ] Data persists across `docker compose down && docker compose up -d` via named volumes (`auth_data`, `casts_data`)
- [ ] `deploy/auth.service`, `deploy/casts.service`, `deploy/web.service` exist and contain valid systemd unit syntax (`systemd-analyze verify deploy/*.service`)

## Dependencies

- SPEC-13 (all services fully functional, Vite `dist/` can be built)

## Verification

```bash
# Build
docker compose build

# Start
docker compose up -d

# All health checks
curl -f http://localhost:4243/health
curl -f http://localhost:4241/health  # expect connection refused — not exposed
curl -f http://localhost:4242/health  # expect connection refused — not exposed

# Login end-to-end
TOKEN=$(curl -s -X POST http://localhost:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"nick","password":"your-password"}' | jq -r .token)

# Post a cast
curl -s -X POST http://localhost:4243/api/casts \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"deployed to prod #monologue"}'

# Verify persistence: restart and confirm cast survives
docker compose restart
sleep 5
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4243/api/casts | jq .

# Systemd unit syntax check
systemd-analyze verify deploy/auth.service deploy/casts.service deploy/web.service
```

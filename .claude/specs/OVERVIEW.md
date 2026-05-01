# Monologue — Microservices Architecture Overview

## System Overview

```txt
┌──────────────────────────────────────────────────────────────────────┐
│  Browser                                                              │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  React SPA  (React Router 7 · TanStack Query 5)                │  │
│  └────────────────────────────┬───────────────────────────────────┘  │
└───────────────────────────────┼──────────────────────────────────────┘
                                │ HTTP  :4243 (single origin)
                ┌───────────────▼────────────────────────┐
                │          Web / BFF                      │
                │          Bun.serve() · TypeScript        │
                │                                         │
                │  ┌───────────────────────────────────┐  │
                │  │  Auth Middleware (protected routes) │  │
                │  │  1. Verify HS256 JWT signature     │  │
                │  │  2. GET :4241/sessions/:jti        │  │
                │  │  3. 404 → 401  |  200 → forward   │  │
                │  └───────────────────────────────────┘  │
                │                                         │
                │  /api/auth/*  ──────────────────────────────▶ :4241
                │  /api/casts/* ──────────────────────────────▶ :4242
                │  /*           → Vite dist (static serve) │
                └─────────────────────┬──────────┬─────────┘
                                      │          │
              :4241                   │          │  :4242
┌───────────────────────────┐         │          │  ┌────────────────────────────┐
│  Auth Service              │◀────────┘          └─▶│  Casts Service              │
│  Rust · Actix-web 4.9      │                       │  Rust · Actix-web 4.9       │
│                            │                       │                             │
│  POST /login               │                       │  GET    /casts              │
│  POST /logout              │                       │  POST   /casts              │
│  GET  /sessions/:jti       │                       │  GET    /casts/:id          │
│  GET  /health              │                       │  PATCH  /casts/:id          │
│                            │                       │  DELETE /casts/:id          │
│  ┌──────────────────────┐  │                       │  POST   /casts/:id/pin      │
│  │  auth.db  (SQLite)   │  │                       │  GET    /health             │
│  │  sessions            │  │                       │                             │
│  └──────────────────────┘  │                       │  ┌──────────────────────┐  │
└───────────────────────────┘                       │  │  casts.db (SQLite)   │  │
                                                    │  │  casts · tags        │  │
                                                    │  │  casts_fts (FTS5)    │  │
                                                    │  └──────────────────────┘  │
                                                    └────────────────────────────┘
```

## Port Map

| Service | Port | Runtime | Role |
|---------|------|---------|------|
| Web / BFF | :4243 | Bun + TypeScript | Browser entry point; JWT validation; service proxy; static asset serving |
| Auth Service | :4241 | Rust + Actix-web | Credential validation; JWT issuance; session lifecycle |
| Casts Service | :4242 | Rust + Actix-web | Cast CRUD; FTS5 full-text search; tag filtering; pin toggle |

> All services bind to `127.0.0.1` in development. The browser exclusively contacts the BFF.
> Inter-service calls never leave localhost. No internal API keys are required in v1.

## Request Flow

```txt
Browser ──▶ BFF :4243
              │
              ├─ POST /api/auth/login   → unprotected → forward to :4241/login
              │
              └─ all other /api/* routes:
                    Auth Middleware
                    ├─ Extract Authorization: Bearer <token>
                    ├─ Verify HS256 signature via MONOLOGUE_JWT_SECRET
                    ├─ Extract jti claim
                    ├─ GET http://localhost:4241/sessions/:jti
                    │     404 → respond 401 Unauthorized (stop)
                    │     200 → continue
                    └─ Forward request to target service as trusted client
```

## Current State Analysis

| Capability | Status | Notes |
|---|---|---|
| Monorepo scaffold | ❌ | Greenfield — nothing exists |
| Auth service | ❌ | Greenfield |
| Casts service | ❌ | Greenfield |
| Web / BFF server | ❌ | Greenfield |
| JWT issuance + session storage | ❌ | Greenfield |
| BFF auth middleware | ❌ | Greenfield |
| Cast CRUD API | ❌ | Greenfield |
| FTS5 full-text search | ❌ | Greenfield |
| BFF proxy routes | ❌ | Greenfield |
| Login page | ❌ | Greenfield |
| Stream + compose | ❌ | Greenfield |
| Cast card + single view | ❌ | Greenfield |
| Search UI + tag pills | ❌ | Greenfield |
| Keyboard shortcuts | ❌ | Greenfield |
| Synthwave styling | ❌ | Greenfield |
| Deployment config | ❌ | Greenfield |

## Deliverable Tree

```txt
monologue/
├── apps/
│   ├── auth/                           # SPEC-02, SPEC-05
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── config.rs
│   │   │   ├── db.rs
│   │   │   ├── error.rs
│   │   │   ├── models.rs
│   │   │   └── handlers/
│   │   │       ├── mod.rs
│   │   │       ├── login.rs
│   │   │       ├── logout.rs
│   │   │       └── sessions.rs
│   │   ├── migrations/
│   │   │   └── 0001_init.sql
│   │   ├── Cargo.toml
│   │   └── .env.example
│   ├── casts/                          # SPEC-03, SPEC-07
│   │   ├── src/
│   │   │   ├── main.rs
│   │   │   ├── config.rs
│   │   │   ├── db.rs
│   │   │   ├── error.rs
│   │   │   ├── models.rs
│   │   │   └── handlers/
│   │   │       ├── mod.rs
│   │   │       ├── list.rs
│   │   │       ├── create.rs
│   │   │       ├── get.rs
│   │   │       ├── update.rs
│   │   │       ├── delete.rs
│   │   │       └── pin.rs
│   │   ├── migrations/
│   │   │   └── 0001_init.sql
│   │   ├── Cargo.toml
│   │   └── .env.example
│   └── web/                            # SPEC-04, SPEC-06, SPEC-08 – SPEC-13
│       ├── src/
│       │   ├── server/
│       │   │   ├── index.ts            # Bun.serve() entry
│       │   │   ├── middleware/
│       │   │   │   └── auth.ts
│       │   │   └── routes/
│       │   │       ├── auth.ts
│       │   │       └── casts.ts
│       │   └── client/
│       │       ├── main.tsx
│       │       ├── router.tsx
│       │       ├── api/
│       │       │   ├── auth.ts
│       │       │   └── casts.ts
│       │       ├── components/
│       │       │   ├── Compose/
│       │       │   │   ├── Compose.tsx
│       │       │   │   └── index.ts
│       │       │   ├── CastCard/
│       │       │   │   ├── CastCard.tsx
│       │       │   │   └── index.ts
│       │       │   ├── Stream/
│       │       │   │   ├── Stream.tsx
│       │       │   │   └── index.ts
│       │       │   └── SearchBar/
│       │       │       ├── SearchBar.tsx
│       │       │       └── index.ts
│       │       ├── hooks/
│       │       │   ├── useAuth.ts
│       │       │   ├── useCasts.ts
│       │       │   └── useKeyboard.ts
│       │       ├── pages/
│       │       │   ├── Login.tsx
│       │       │   ├── Stream.tsx
│       │       │   └── SingleCast.tsx
│       │       └── styles/
│       │           ├── tokens.css
│       │           └── global.css
│       ├── index.html
│       ├── vite.config.ts
│       ├── package.json
│       └── .env.example
├── turbo.json                          # SPEC-01
├── package.json                        # SPEC-01
├── mise.toml                           # SPEC-01
└── .env.example                        # SPEC-01
```

## Success Criteria

- [ ] `turbo dev` starts all three services with no errors
- [ ] `curl -f http://localhost:4241/health` returns 200
- [ ] `curl -f http://localhost:4242/health` returns 200
- [ ] `curl -f http://localhost:4243/health` returns 200
- [ ] `POST /api/auth/login` with valid credentials returns JWT
- [ ] `POST /api/auth/logout` with valid JWT deletes session; subsequent check of jti returns 404
- [ ] `GET /api/casts` without JWT returns 401
- [ ] `GET /api/casts` with valid JWT returns paginated cast list
- [ ] `POST /api/casts` with valid JWT and `{"body":"…"}` returns 201 with cast object
- [ ] `GET /api/casts?q=term` returns FTS5-matched casts
- [ ] `cargo clippy --manifest-path apps/auth/Cargo.toml -- -W clippy::pedantic` exits 0
- [ ] `cargo clippy --manifest-path apps/casts/Cargo.toml -- -W clippy::pedantic` exits 0
- [ ] `bun run --cwd apps/web typecheck` exits 0
- [ ] Login page renders at `/login`; successful login redirects to `/`
- [ ] Compose box posts cast on `Cmd+Enter`; cast appears in stream feed

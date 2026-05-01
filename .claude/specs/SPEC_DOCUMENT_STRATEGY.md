# Monologue — Delivery Strategy

## Phase Overview

| Phase | Specs | Description | Depends On |
|-------|-------|-------------|------------|
| 1 | SPEC-01 – SPEC-04 | Monorepo scaffold + all three service skeletons | — |
| 2 | SPEC-05, SPEC-06 | Auth service implementation + BFF auth middleware | Phase 1 |
| 3 | SPEC-07, SPEC-08 | Casts service implementation + BFF cast proxy routes | Phase 2 |
| 4 | SPEC-09 – SPEC-12 | Full frontend: login, stream, cast card, search UI | Phase 3 |
| 5 | SPEC-13, SPEC-14 | Keyboard shortcuts, synthwave polish, deployment | Phase 4 |

## Dependency Graph

```txt
Phase 1:
  SPEC-01 (monorepo) ──▶ SPEC-02 (auth skeleton)
                     ├──▶ SPEC-03 (casts skeleton)
                     └──▶ SPEC-04 (web skeleton)

Phase 2:
  SPEC-02 + SPEC-04 ──▶ SPEC-05 (auth impl)
  SPEC-04 + SPEC-05 ──▶ SPEC-06 (BFF auth middleware)

Phase 3:
  SPEC-03            ──▶ SPEC-07 (casts impl)
  SPEC-06 + SPEC-07  ──▶ SPEC-08 (BFF cast proxy)

Phase 4:
  SPEC-06            ──▶ SPEC-09 (login page)
  SPEC-08            ──▶ SPEC-10 (stream + compose)
  SPEC-08            ──▶ SPEC-11 (cast card + single view)
  SPEC-08 + SPEC-10  ──▶ SPEC-12 (search UI + tag pills)

Phase 5:
  SPEC-10 + SPEC-11 + SPEC-12 ──▶ SPEC-13 (keyboard + styling)
  SPEC-13                      ──▶ SPEC-14 (deployment)
```

## Spec Index

| Spec | Title | Phase | Key Deliverables |
|------|-------|-------|-----------------|
| SPEC-01 | Monorepo Scaffold | 1 | `turbo.json`, `mise.toml`, root `package.json`, `.env.example` |
| SPEC-02 | Auth Service Skeleton | 1 | `apps/auth/` — Actix-web boots, `GET /health`, SQLite migration |
| SPEC-03 | Casts Service Skeleton | 1 | `apps/casts/` — Actix-web boots, `GET /health`, SQLite + FTS5 migration |
| SPEC-04 | Web / BFF Server Skeleton | 1 | `apps/web/` — Bun.serve() boots, `GET /health`, Vite config, React shell |
| SPEC-05 | Auth Service Implementation | 2 | Login, logout, session introspection handlers |
| SPEC-06 | BFF Auth Middleware + Auth Proxy | 2 | JWT validation middleware, `/api/auth/*` proxy routes |
| SPEC-07 | Casts Service Implementation | 3 | Full CRUD + FTS5 search + tag parsing + pin toggle |
| SPEC-08 | BFF Casts Proxy Routes | 3 | `/api/casts/*` proxy routes, protected by SPEC-06 middleware |
| SPEC-09 | Login Page | 4 | `/login` route, form, credential submission, JWT storage, redirect |
| SPEC-10 | Stream View + Compose | 4 | `/` route, compose box, `Cmd+Enter` to post, infinite scroll feed |
| SPEC-11 | Cast Card + Single Cast View | 4 | `CastCard` component, `/cast/:id` route, inline edit flow |
| SPEC-12 | Search UI + Tag Pills | 4 | Debounced search bar (300ms), tag pill components, tag filter |
| SPEC-13 | Keyboard Shortcuts + Synthwave Styling | 5 | `useKeyboard` hook, CSS design tokens, global synthwave styles |
| SPEC-14 | Deployment | 5 | Docker Compose (3 services), `.env.example`, optional systemd units |

## Phase Exit Criteria

### Phase 1 Exit

- [ ] `turbo dev` starts all three services with no errors in stdout
- [ ] `curl -f http://localhost:4241/health` → 200
- [ ] `curl -f http://localhost:4242/health` → 200
- [ ] `curl -f http://localhost:4243/health` → 200
- [ ] `sqlite3 apps/auth/auth.db ".schema"` shows `sessions` table
- [ ] `sqlite3 apps/casts/casts.db ".schema"` shows `casts`, `tags`, `casts_fts` tables
- [ ] `cargo build --manifest-path apps/auth/Cargo.toml` exits 0
- [ ] `cargo build --manifest-path apps/casts/Cargo.toml` exits 0
- [ ] `bun run --cwd apps/web build` exits 0 (Vite build of React shell)

### Phase 2 Exit

- [ ] `POST http://localhost:4241/login` with valid credentials returns `{"token":"<jwt>"}` and 200
- [ ] `POST http://localhost:4241/login` with wrong password returns 401
- [ ] `GET http://localhost:4241/sessions/:jti` returns 200 for an active jti
- [ ] `POST http://localhost:4241/logout` with `{"jti":"<jti>"}` returns 204; subsequent `GET /sessions/:jti` returns 404
- [ ] `curl http://localhost:4243/api/casts` (no token) → 401
- [ ] `curl -H "Authorization: Bearer <bad-token>" http://localhost:4243/api/casts` → 401
- [ ] `curl -H "Authorization: Bearer <valid-token>" http://localhost:4243/api/casts` → forwarded to :4242 (even if 404 since casts service has no data yet — not 401)

### Phase 3 Exit

- [ ] `POST http://localhost:4243/api/casts` with valid JWT and `{"body":"hello #world"}` returns 201 and cast object
- [ ] `GET http://localhost:4243/api/casts` returns `{"casts":[…],"next_cursor":null}`
- [ ] `GET http://localhost:4243/api/casts?q=hello` returns the cast from above
- [ ] `GET http://localhost:4243/api/casts?tag=world` returns the cast from above
- [ ] `DELETE http://localhost:4243/api/casts/:id` returns 204; subsequent `GET /api/casts` excludes it
- [ ] `POST http://localhost:4243/api/casts/:id/pin` toggles `pinned` to `true`; second call toggles back to `false`
- [ ] `cargo clippy --manifest-path apps/auth/Cargo.toml -- -W clippy::pedantic` exits 0
- [ ] `cargo clippy --manifest-path apps/casts/Cargo.toml -- -W clippy::pedantic` exits 0

### Phase 4 Exit

- [ ] Navigating to `http://localhost:4243` without a token redirects to `/login`
- [ ] Login form submits credentials; on success, JWT is stored in `localStorage` and page redirects to `/`
- [ ] Compose textarea at `/` posts a cast on `Cmd+Enter`; cast appears at top of feed within 1 second
- [ ] Stream feed paginates on scroll; second page loads when first page bottom is reached
- [ ] Search input filters the feed within 300ms debounce; empty input restores full feed
- [ ] Tag pills on cast cards are rendered; clicking a pill filters by that tag
- [ ] `/cast/:id` renders the full cast; clicking edit swaps to textarea with current body pre-filled
- [ ] Saving an edit calls `PATCH /api/casts/:id` and re-renders with updated body
- [ ] `bun run --cwd apps/web typecheck` exits 0

### Phase 5 Exit

- [ ] `Cmd+Enter` in compose submits the cast without mouse interaction
- [ ] `Esc` in compose clears the textarea content
- [ ] Pressing `/` from anywhere on the page focuses the search bar
- [ ] Pressing `P` with a cast focused toggles its pin state
- [ ] All color values reference `--bg-base`, `--accent-primary`, or other tokens from `tokens.css`
- [ ] No hardcoded hex colors outside of `tokens.css`
- [ ] `docker compose build` exits 0
- [ ] `docker compose up -d` starts all services and all three health checks pass

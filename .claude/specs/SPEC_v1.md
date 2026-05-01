# Monologue — Personal Thought Stream

> A private, single-user micro-journal styled after Twitter. No followers. No feed. No audience. Just you and the void.

---

## Overview

**Monologue** is a self-hosted web app that lets a single authenticated user post short-form thoughts ("casts") into a private, append-only stream. It looks and feels like Twitter but has zero social infrastructure — no public profiles, no sharing, no notifications. The point is frictionless venting.

### Goals

- Zero friction from thought → posted
- Fast, keyboard-first UI
- Searchable history
- Self-hosted, runs on local hardware (DGX Spark / Raspberry Pi via Tailscale)
- No telemetry, no external auth providers, no cloud dependencies

### Non-Goals

- Multi-user support
- Public visibility of any kind
- Media uploads (v1)
- Mobile app (PWA acceptable)

---

## Stack

| Layer | Tech |
|---|---|
| API server | Rust (`axum`) |
| Database | SQLite via `sqlx` (async, compile-time checked) |
| Auth | Single-user JWT; secret stored in env |
| Frontend | React + TypeScript (Bun runtime) |
| Bundler | Vite |
| Styling | CSS Modules or plain CSS (synthwave aesthetic) |
| Dev | `cargo-watch` + `bun run dev` |
| Deployment | Single binary + static assets, systemd unit or Docker |

---

## Data Model

### `casts` table

```sql
CREATE TABLE casts (
  id        TEXT PRIMARY KEY,   -- nanoid (21 chars)
  body      TEXT NOT NULL,
  chars     INTEGER NOT NULL,   -- cached body length
  created_at TEXT NOT NULL,     -- ISO 8601 UTC
  edited_at  TEXT,              -- ISO 8601 UTC, nullable
  deleted    INTEGER NOT NULL DEFAULT 0,  -- soft delete
  pinned     INTEGER NOT NULL DEFAULT 0
);
```

### `tags` table (optional v1 stretch)

```sql
CREATE TABLE tags (
  cast_id TEXT NOT NULL REFERENCES casts(id),
  tag     TEXT NOT NULL,
  PRIMARY KEY (cast_id, tag)
);
```

> Hashtags in cast body are parsed and mirrored here for indexed filtering.

---

## Auth

Single superuser model. No user table.

- `MONOLOGUE_USERNAME` and `MONOLOGUE_PASSWORD_HASH` (bcrypt) in `.env`
- `POST /auth/login` → validates credentials → returns signed JWT (HS256)
- JWT stored in `localStorage`, sent as `Authorization: Bearer <token>`
- Token expiry: 30 days (configurable via `MONOLOGUE_JWT_TTL_DAYS`)
- No refresh token in v1; just re-login

**Rust crates:** `axum`, `jsonwebtoken`, `bcrypt`, `dotenvy`

---

## API

Base path: `/api/v1`

All routes except `POST /auth/login` require a valid JWT.

### Auth

| Method | Path | Description |
|---|---|---|
| `POST` | `/auth/login` | Returns JWT on valid credentials |
| `POST` | `/auth/logout` | Client-side only (clear token); endpoint is a no-op |

### Casts

| Method | Path | Description |
|---|---|---|
| `GET` | `/casts` | Paginated list, newest first |
| `POST` | `/casts` | Create a cast |
| `GET` | `/casts/:id` | Single cast |
| `PATCH` | `/casts/:id` | Edit body |
| `DELETE` | `/casts/:id` | Soft delete |
| `POST` | `/casts/:id/pin` | Pin/unpin toggle |

#### `GET /casts` query params

| Param | Type | Default | Description |
|---|---|---|---|
| `cursor` | string | — | Pagination cursor (cast id) |
| `limit` | int | 30 | Max 100 |
| `q` | string | — | Full-text search (SQLite FTS5) |
| `tag` | string | — | Filter by hashtag |
| `pinned` | bool | — | Return only pinned |

#### `POST /casts` body

```json
{
  "body": "string, max 500 chars"
}
```

Response: `201 Created` with the cast object.

#### Cast object shape

```json
{
  "id": "abc123",
  "body": "just vibing in the terminal",
  "chars": 27,
  "tags": ["vibing"],
  "created_at": "2026-05-01T14:22:00Z",
  "edited_at": null,
  "pinned": false
}
```

---

## Frontend

### Views

#### `/login`
- Minimal form: username + password
- Submits to `POST /api/v1/auth/login`
- On success → redirect to `/`

#### `/` — Stream
- Compose box pinned to top (textarea, char counter, `Cmd+Enter` to post)
- Infinite scroll feed of casts, newest first
- Each cast shows: body, relative timestamp, tag pills, edit/delete/pin controls on hover
- Search bar in header filters via `?q=`

#### `/cast/:id` — Single Cast
- Full cast view, no replies
- Edit in-place (textarea swap)

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `Cmd+Enter` | Submit compose |
| `Esc` | Clear compose / cancel edit |
| `/` | Focus search |
| `P` | Toggle pin on focused cast |

### Aesthetic Direction

Synthwave / terminal noir. Dark background (`#0d0d0f`), electric accent (`#b14aed` or `#00ffe7`), monospaced or hybrid type. Feels like a personal OS, not a social network. No avatars, no follower counts, no engagement metrics anywhere in the UI.

Reference vibe: Warp terminal meets early Twitter.

---

## Search

Use SQLite FTS5 virtual table mirroring `casts.body`.

```sql
CREATE VIRTUAL TABLE casts_fts USING fts5(
  body,
  content='casts',
  content_rowid='rowid'
);
```

Triggers keep FTS in sync on insert/update/delete.

Search is triggered client-side on 300ms debounce via `GET /casts?q=<term>`.

---

## Configuration (`.env`)

```env
MONOLOGUE_USERNAME=nick
MONOLOGUE_PASSWORD_HASH=$2b$12$...   # bcrypt hash
MONOLOGUE_JWT_SECRET=<random 64-char hex>
MONOLOGUE_JWT_TTL_DAYS=30
MONOLOGUE_DB_PATH=./monologue.db
MONOLOGUE_PORT=4242
MONOLOGUE_STATIC_DIR=./dist           # Vite build output
```

---

## Project Structure

```
monologue/
├── server/                   # Rust axum backend
│   ├── src/
│   │   ├── main.rs
│   │   ├── auth.rs           # JWT + login handler
│   │   ├── casts.rs          # CRUD handlers
│   │   ├── db.rs             # sqlx pool setup, migrations
│   │   ├── error.rs          # AppError → axum IntoResponse
│   │   └── models.rs         # Cast, CreateCast, etc.
│   ├── migrations/
│   │   └── 0001_init.sql
│   └── Cargo.toml
├── client/                   # React + Vite frontend
│   ├── src/
│   │   ├── main.tsx
│   │   ├── api/              # typed fetch wrappers
│   │   ├── components/
│   │   │   ├── Compose.tsx
│   │   │   ├── CastCard.tsx
│   │   │   ├── Stream.tsx
│   │   │   └── SearchBar.tsx
│   │   ├── hooks/
│   │   │   ├── useCasts.ts   # infinite scroll + search
│   │   │   └── useAuth.ts
│   │   └── styles/
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json          # bun lockfile
├── .env.example
└── README.md
```

---

## Deployment

### Option A — Systemd on DGX Spark

Build release binary + Vite output, copy to target, run as systemd service. Axum serves static files from `MONOLOGUE_STATIC_DIR` when `NODE_ENV=production`.

### Option B — Docker

Single-stage Dockerfile: Rust builder → strip binary → copy `dist/` → `CMD ./monologue`.

Expose via Cloudflare Tunnel for remote access through Tailscale or public DNS — no port forwarding required.

---

## Milestones

| # | Milestone | Scope |
|---|---|---|
| 1 | **Skeleton** | Axum server boots, SQLite migrations run, health endpoint |
| 2 | **Auth** | Login, JWT middleware, protected routes |
| 3 | **Casts API** | Full CRUD + soft delete + pin |
| 4 | **Search** | FTS5 setup + `?q=` param wired |
| 5 | **Frontend** | Login page, stream, compose, cast card |
| 6 | **Search UI** | Debounced search bar, tag pills |
| 7 | **Polish** | Keyboard shortcuts, synthwave styling, PWA manifest |
| 8 | **Deploy** | Systemd unit or Docker + Cloudflare Tunnel |

---

## Stretch / v2

- **Moods** — emoji-tagged emotional state per cast (`:rage:`, `:galaxy-brain:`)
- **Media** — image/video attach stored locally
- **Export** — dump full stream as JSON or Markdown
- **Daily digest** — cron job that emails a summary of yesterday's casts
- **MCP server** — expose read-only cast history to local LLM context (fits your loclaude/LCP work)

# SPEC-03: Casts Service Skeleton

## Context

The casts service is a minimal Actix-web 4.9 process that boots on `:4242`, connects to its own
SQLite database (`casts.db`), and runs migrations that create the `casts`, `tags`, and `casts_fts`
FTS5 virtual tables with their sync triggers. No CRUD handlers yet — those are SPEC-07. This spec
confirms the Rust project compiles, the schema is correct, and the service integrates with
`turbo dev`.

## Prerequisites

- SPEC-01 complete (`apps/` directory exists, monorepo scaffold)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/casts/Cargo.toml` | Crate manifest with all required dependencies |
| `apps/casts/src/main.rs` | Actix-web server entry, `GET /health`, startup |
| `apps/casts/src/config.rs` | Typed config struct read from environment |
| `apps/casts/src/db.rs` | `sqlx` pool initialisation and migration runner |
| `apps/casts/src/error.rs` | `AppError` implementing `actix_web::ResponseError` |
| `apps/casts/src/models.rs` | `Cast`, `CreateCast`, `UpdateCast`, `CastQuery` types |
| `apps/casts/migrations/0001_init.sql` | `casts`, `tags`, FTS5, trigger DDL |
| `apps/casts/.env.example` | Casts-specific environment variables |
| `apps/casts/package.json` | Turbo shim for `dev`/`build`/`check` scripts |

## Content Specification

### `apps/casts/Cargo.toml`

```toml
[package]
name = "monologue-casts"
version = "0.1.0"
edition = "2021"

[dependencies]
actix-web  = "4.9"
sqlx       = { version = "0.8", features = ["sqlite", "runtime-tokio", "migrate", "time"] }
tokio      = { version = "1", features = ["full"] }
serde      = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror  = "2"
nanoid     = "0.4"
dotenvy    = "0.15"
tracing    = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }

[profile.release]
strip = true
opt-level = 3
```

### `apps/casts/migrations/0001_init.sql`

```sql
CREATE TABLE IF NOT EXISTS casts (
  id         TEXT PRIMARY KEY,            -- nanoid (21 chars)
  body       TEXT NOT NULL,
  chars      INTEGER NOT NULL,            -- cached body.len()
  created_at TEXT NOT NULL,              -- ISO 8601 UTC
  edited_at  TEXT,                        -- ISO 8601 UTC, nullable
  deleted    INTEGER NOT NULL DEFAULT 0,  -- soft delete flag
  pinned     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tags (
  cast_id TEXT NOT NULL REFERENCES casts(id) ON DELETE CASCADE,
  tag     TEXT NOT NULL,
  PRIMARY KEY (cast_id, tag)
);

CREATE VIRTUAL TABLE IF NOT EXISTS casts_fts USING fts5(
  body,
  content='casts',
  content_rowid='rowid'
);

-- Keep FTS in sync
CREATE TRIGGER IF NOT EXISTS casts_ai AFTER INSERT ON casts BEGIN
  INSERT INTO casts_fts(rowid, body) VALUES (new.rowid, new.body);
END;

CREATE TRIGGER IF NOT EXISTS casts_au AFTER UPDATE ON casts BEGIN
  INSERT INTO casts_fts(casts_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
  INSERT INTO casts_fts(rowid, body) VALUES (new.rowid, new.body);
END;

CREATE TRIGGER IF NOT EXISTS casts_ad AFTER DELETE ON casts BEGIN
  INSERT INTO casts_fts(casts_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
END;
```

### `apps/casts/src/config.rs`

```rust
use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub port:    u16,
    pub db_path: String,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            port:    env::var("MONOLOGUE_CASTS_PORT")
                         .unwrap_or_else(|_| "4242".into())
                         .parse()?,
            db_path: env::var("MONOLOGUE_CASTS_DB_PATH")
                         .unwrap_or_else(|_| "./casts.db".into()),
        })
    }
}
```

### `apps/casts/src/models.rs`

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Cast {
    pub id:         String,
    pub body:       String,
    pub chars:      i64,
    pub created_at: String,
    pub edited_at:  Option<String>,
    pub pinned:     bool,
}

#[derive(Debug, Deserialize)]
pub struct CreateCast {
    pub body: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCast {
    pub body: String,
}

#[derive(Debug, Deserialize)]
pub struct CastQuery {
    pub cursor: Option<String>,
    pub limit:  Option<i64>,
    pub q:      Option<String>,
    pub tag:    Option<String>,
    pub pinned: Option<bool>,
}
```

### `apps/casts/src/error.rs`

```rust
use actix_web::{HttpResponse, ResponseError};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("not found")]
    NotFound,
    #[error("bad request: {0}")]
    BadRequest(String),
    #[error("internal error")]
    Internal(#[from] anyhow::Error),
}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let body = serde_json::json!({ "error": self.to_string() });
        match self {
            Self::NotFound => HttpResponse::NotFound().json(body),
            Self::BadRequest(_) => HttpResponse::BadRequest().json(body),
            Self::Internal(_) => HttpResponse::InternalServerError().json(body),
        }
    }
}
```

### `apps/casts/src/main.rs`

```rust
#![warn(clippy::pedantic)]

mod config;
mod db;
mod error;
mod models;

use actix_web::{get, web, App, HttpResponse, HttpServer};
use tracing_subscriber::EnvFilter;

#[get("/health")]
async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok" }))
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();

    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env())
        .init();

    let cfg = config::Config::from_env()?;
    let db  = web::Data::new(db::Db::connect(&cfg.db_path).await?);
    let port = cfg.port;

    HttpServer::new(move || {
        App::new()
            .app_data(db.clone())
            .service(health)
    })
    .bind(("127.0.0.1", port))?
    .run()
    .await?;

    Ok(())
}
```

### `apps/casts/.env.example`

```env
MONOLOGUE_CASTS_DB_PATH=./casts.db
MONOLOGUE_CASTS_PORT=4242
RUST_LOG=info
```

### `apps/casts/package.json`

```json
{
  "name": "@monologue/casts",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev":   "cargo watch -x run",
    "build": "cargo build --release",
    "check": "cargo clippy -- -W clippy::pedantic"
  }
}
```

## Acceptance Criteria

- [ ] `cargo build --manifest-path apps/casts/Cargo.toml` exits 0
- [ ] `cargo run --manifest-path apps/casts/Cargo.toml` starts without panicking
- [ ] `curl -f http://localhost:4242/health` returns `{"status":"ok"}` and HTTP 200
- [ ] `sqlite3 apps/casts/casts.db ".schema"` shows `CREATE TABLE casts`, `CREATE TABLE tags`, `CREATE VIRTUAL TABLE casts_fts`
- [ ] `sqlite3 apps/casts/casts.db ".schema"` shows all three FTS sync triggers (`casts_ai`, `casts_au`, `casts_ad`)
- [ ] `cargo clippy --manifest-path apps/casts/Cargo.toml -- -W clippy::pedantic` exits 0
- [ ] Service binds to `127.0.0.1:4242`, not `0.0.0.0`

## Dependencies

- SPEC-01 (`apps/` directory, monorepo scaffold)

## Verification

```bash
# Build
cargo build --manifest-path apps/casts/Cargo.toml

# Lint
cargo clippy --manifest-path apps/casts/Cargo.toml -- -W clippy::pedantic

# Start in background
cargo run --manifest-path apps/casts/Cargo.toml &
sleep 2

# Health check
curl -f http://localhost:4242/health

# Confirm schema
sqlite3 apps/casts/casts.db ".schema"

kill %1
```

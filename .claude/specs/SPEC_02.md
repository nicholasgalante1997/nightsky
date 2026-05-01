# SPEC-02: Auth Service Skeleton

## Context

The auth service is a minimal Actix-web 4.9 process that boots on `:4241`, connects to its own
SQLite database (`auth.db`), runs pending migrations on startup, and responds to `GET /health`.
No business logic yet — that is SPEC-05. This spec exists to confirm the Rust project compiles,
the DB layer initialises correctly, and the service integrates cleanly into `turbo dev`.

## Prerequisites

- SPEC-01 complete (`apps/` directory exists, turbo + mise configured)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/auth/Cargo.toml` | Crate manifest with all required dependencies |
| `apps/auth/src/main.rs` | Actix-web server entry, route registration, startup |
| `apps/auth/src/config.rs` | Typed config struct read from environment |
| `apps/auth/src/db.rs` | `sqlx` pool initialisation and migration runner |
| `apps/auth/src/error.rs` | `AppError` implementing `actix_web::ResponseError` |
| `apps/auth/migrations/0001_init.sql` | `sessions` table DDL |
| `apps/auth/.env.example` | Auth-specific environment variables |

## Content Specification

### `apps/auth/Cargo.toml`

```toml
[package]
name = "monologue-auth"
version = "0.1.0"
edition = "2021"

[dependencies]
actix-web     = "4.9"
sqlx          = { version = "0.8", features = ["sqlite", "runtime-tokio", "migrate", "time"] }
tokio         = { version = "1", features = ["full"] }
serde         = { version = "1", features = ["derive"] }
serde_json    = "1"
thiserror     = "2"
dotenvy       = "0.15"
tracing       = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }

[profile.release]
strip = true
opt-level = 3
```

### `apps/auth/migrations/0001_init.sql`

```sql
CREATE TABLE IF NOT EXISTS sessions (
  jti        TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL   -- ISO 8601 UTC
);
```

### `apps/auth/src/config.rs`

```rust
#[warn(clippy::pedantic)]

use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub port:          u16,
    pub db_path:       String,
    pub username:      String,
    pub password_hash: String,
    pub jwt_secret:    String,
    pub jwt_ttl_days:  u64,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            port:          env::var("MONOLOGUE_AUTH_PORT")
                               .unwrap_or_else(|_| "4241".into())
                               .parse()?,
            db_path:       env::var("MONOLOGUE_AUTH_DB_PATH")
                               .unwrap_or_else(|_| "./auth.db".into()),
            username:      env::var("MONOLOGUE_USERNAME")?,
            password_hash: env::var("MONOLOGUE_PASSWORD_HASH")?,
            jwt_secret:    env::var("MONOLOGUE_JWT_SECRET")?,
            jwt_ttl_days:  env::var("MONOLOGUE_JWT_TTL_DAYS")
                               .unwrap_or_else(|_| "30".into())
                               .parse()?,
        })
    }
}
```

### `apps/auth/src/db.rs`

```rust
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};

pub struct Db {
    pub pool: SqlitePool,
}

impl Db {
    pub async fn connect(db_path: &str) -> anyhow::Result<Self> {
        let url = format!("sqlite:{db_path}?mode=rwc");
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect(&url)
            .await?;

        sqlx::migrate!("./migrations").run(&pool).await?;

        Ok(Self { pool })
    }
}
```

### `apps/auth/src/error.rs`

```rust
use actix_web::{HttpResponse, ResponseError};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("invalid credentials")]
    InvalidCredentials,
    #[error("not found")]
    NotFound,
    #[error("internal error")]
    Internal(#[from] anyhow::Error),
}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let body = serde_json::json!({ "error": self.to_string() });
        match self {
            Self::InvalidCredentials => HttpResponse::Unauthorized().json(body),
            Self::NotFound => HttpResponse::NotFound().json(body),
            Self::Internal(_) => HttpResponse::InternalServerError().json(body),
        }
    }
}
```

### `apps/auth/src/main.rs`

```rust
#![warn(clippy::pedantic)]

mod config;
mod db;
mod error;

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
    let cfg = web::Data::new(cfg.clone());
    let port = cfg.port;

    HttpServer::new(move || {
        App::new()
            .app_data(db.clone())
            .app_data(cfg.clone())
            .service(health)
    })
    .bind(("127.0.0.1", port))?
    .run()
    .await?;

    Ok(())
}
```

### `apps/auth/.env.example`

```env
MONOLOGUE_USERNAME=nick
MONOLOGUE_PASSWORD_HASH=$2b$12$...
MONOLOGUE_JWT_SECRET=<random-64-char-hex>
MONOLOGUE_JWT_TTL_DAYS=30
MONOLOGUE_AUTH_DB_PATH=./auth.db
MONOLOGUE_AUTH_PORT=4241
RUST_LOG=info
```

### Turbo integration — `apps/auth/package.json` (shim)

Turborepo orchestrates Node/Bun workspaces. Rust services integrate via a minimal `package.json`
shim so turbo can invoke `cargo` commands as named tasks.

```json
{
  "name": "@monologue/auth",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev":   "cargo watch -x run",
    "build": "cargo build --release",
    "check": "cargo clippy -- -W clippy::pedantic"
  }
}
```

> `cargo-watch` must be installed: `cargo install cargo-watch`.

## Acceptance Criteria

- [ ] `cargo build --manifest-path apps/auth/Cargo.toml` exits 0
- [ ] `cargo run --manifest-path apps/auth/Cargo.toml` starts without panicking
- [ ] `curl -f http://localhost:4241/health` returns `{"status":"ok"}` and HTTP 200
- [ ] `sqlite3 apps/auth/auth.db ".schema"` shows `CREATE TABLE sessions`
- [ ] `cargo clippy --manifest-path apps/auth/Cargo.toml -- -W clippy::pedantic` exits 0
- [ ] Service binds to `127.0.0.1:4241`, not `0.0.0.0`

## Dependencies

- SPEC-01 (`apps/` directory, monorepo scaffold)

## Verification

```bash
# Build
cargo build --manifest-path apps/auth/Cargo.toml

# Lint
cargo clippy --manifest-path apps/auth/Cargo.toml -- -W clippy::pedantic

# Start (in background for testing)
cargo run --manifest-path apps/auth/Cargo.toml &
sleep 2

# Health check
curl -f http://localhost:4241/health

# Confirm DB schema
sqlite3 apps/auth/auth.db ".schema"

kill %1
```

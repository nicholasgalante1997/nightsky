# SPEC-05: Auth Service Implementation

## Context

The auth service skeleton (SPEC-02) proves the process starts and migrations run. This spec adds
the three handlers that give the service its purpose: `POST /login` issues JWTs and writes a
session row, `POST /logout` deletes that row (real server-side op), and `GET /sessions/:jti`
is the introspection endpoint the BFF calls on every protected request to confirm a token has
not been logged out.

## Prerequisites

- SPEC-02 complete (`apps/auth/` builds, `/health` responds, `sessions` table exists)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/auth/src/handlers/mod.rs` | Re-exports all handler modules |
| `apps/auth/src/handlers/login.rs` | `POST /login` — credential check, JWT issue, session insert |
| `apps/auth/src/handlers/logout.rs` | `POST /logout` — session delete |
| `apps/auth/src/handlers/sessions.rs` | `GET /sessions/{jti}` — session existence check |
| `apps/auth/src/models.rs` | Request/response types and JWT claims |
| `apps/auth/Cargo.toml` | Add `jsonwebtoken`, `bcrypt`, `nanoid`, `time` crates |

## Content Specification

### Additional Cargo dependencies

```toml
jsonwebtoken = "9"
bcrypt        = "0.15"
nanoid        = "0.4"
time          = { version = "0.3", features = ["formatting", "parsing", "serde"] }
```

### `apps/auth/src/models.rs`

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
}

#[derive(Debug, Deserialize)]
pub struct LogoutRequest {
    pub jti: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub jti: String,
    pub iat: i64,
    pub exp: i64,
}
```

### `apps/auth/src/handlers/login.rs`

```rust
use actix_web::{post, web, HttpResponse};
use jsonwebtoken::{encode, EncodingKey, Header};
use nanoid::nanoid;
use time::OffsetDateTime;

use crate::{
    config::Config,
    db::Db,
    error::AppError,
    models::{Claims, LoginRequest, LoginResponse},
};

#[post("/login")]
pub async fn login(
    db:   web::Data<Db>,
    cfg:  web::Data<Config>,
    body: web::Json<LoginRequest>,
) -> Result<HttpResponse, AppError> {
    if body.username != cfg.username {
        return Err(AppError::InvalidCredentials);
    }

    let valid = bcrypt::verify(&body.password, &cfg.password_hash)
        .map_err(|e| AppError::Internal(e.into()))?;
    if !valid {
        return Err(AppError::InvalidCredentials);
    }

    let now = OffsetDateTime::now_utc();
    let exp = now + time::Duration::days(cfg.jwt_ttl_days as i64);
    let jti = nanoid!();

    let claims = Claims {
        sub: cfg.username.clone(),
        jti: jti.clone(),
        iat: now.unix_timestamp(),
        exp: exp.unix_timestamp(),
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(cfg.jwt_secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(e.into()))?;

    let expires_at = exp
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|e| AppError::Internal(e.into()))?;

    sqlx::query!(
        "INSERT INTO sessions (jti, expires_at) VALUES (?, ?)",
        jti,
        expires_at
    )
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    // Prune expired sessions on each login (single-user: no contention risk)
    sqlx::query!("DELETE FROM sessions WHERE expires_at < datetime('now')")
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    Ok(HttpResponse::Ok().json(LoginResponse { token }))
}
```

### `apps/auth/src/handlers/logout.rs`

```rust
use actix_web::{post, web, HttpResponse};

use crate::{db::Db, error::AppError, models::LogoutRequest};

#[post("/logout")]
pub async fn logout(
    db:   web::Data<Db>,
    body: web::Json<LogoutRequest>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query!(
        "DELETE FROM sessions WHERE jti = ?",
        body.jti
    )
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    Ok(HttpResponse::NoContent().finish())
}
```

### `apps/auth/src/handlers/sessions.rs`

```rust
use actix_web::{get, web, HttpResponse};

use crate::{db::Db, error::AppError};

#[get("/sessions/{jti}")]
pub async fn get_session(
    db:  web::Data<Db>,
    jti: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let row = sqlx::query!(
        "SELECT jti FROM sessions WHERE jti = ? AND expires_at > datetime('now')",
        *jti
    )
    .fetch_optional(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    match row {
        Some(_) => Ok(HttpResponse::Ok().json(serde_json::json!({ "active": true }))),
        None    => Err(AppError::NotFound),
    }
}
```

### `apps/auth/src/handlers/mod.rs`

```rust
pub mod login;
pub mod logout;
pub mod sessions;
```

### Updated `apps/auth/src/main.rs` — register handlers

```rust
#![warn(clippy::pedantic)]

mod config;
mod db;
mod error;
mod handlers;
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

    let cfg  = config::Config::from_env()?;
    let db   = web::Data::new(db::Db::connect(&cfg.db_path).await?);
    let cfg  = web::Data::new(cfg);
    let port = cfg.port;

    HttpServer::new(move || {
        App::new()
            .app_data(db.clone())
            .app_data(cfg.clone())
            .service(health)
            .service(handlers::login::login)
            .service(handlers::logout::logout)
            .service(handlers::sessions::get_session)
    })
    .bind(("127.0.0.1", port))?
    .run()
    .await?;

    Ok(())
}
```

## Acceptance Criteria

- [ ] `POST http://localhost:4241/login` with `{"username":"nick","password":"correct"}` returns `{"token":"<jwt>"}` and HTTP 200
- [ ] `POST http://localhost:4241/login` with wrong password returns HTTP 401
- [ ] `POST http://localhost:4241/login` with wrong username returns HTTP 401
- [ ] After login, `GET http://localhost:4241/sessions/<jti>` returns HTTP 200 `{"active":true}`
- [ ] `POST http://localhost:4241/logout` with `{"jti":"<jti>"}` returns HTTP 204
- [ ] After logout, `GET http://localhost:4241/sessions/<jti>` returns HTTP 404
- [ ] `POST http://localhost:4241/logout` with a non-existent jti returns HTTP 404
- [ ] JWT claims include `sub`, `jti`, `iat`, `exp` fields
- [ ] `cargo clippy --manifest-path apps/auth/Cargo.toml -- -W clippy::pedantic` exits 0

## Dependencies

- SPEC-02 (`apps/auth/` skeleton with DB, config, error types)

## Verification

```bash
# Start auth service
cargo run --manifest-path apps/auth/Cargo.toml &
sleep 2

# Login with valid credentials
TOKEN=$(curl -s -X POST http://localhost:4241/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"nick","password":"your-password"}' | jq -r .token)

echo "TOKEN: $TOKEN"

# Extract jti (middle segment of JWT, base64-decoded)
JTI=$(echo "$TOKEN" | cut -d. -f2 | base64 -d 2>/dev/null | jq -r .jti)

# Check session is active
curl -f http://localhost:4241/sessions/$JTI

# Logout
curl -f -X POST http://localhost:4241/logout \
  -H 'Content-Type: application/json' \
  -d "{\"jti\":\"$JTI\"}"

# Session should now be gone
curl -o /dev/null -w "%{http_code}" http://localhost:4241/sessions/$JTI
# expect 404

kill %1
```

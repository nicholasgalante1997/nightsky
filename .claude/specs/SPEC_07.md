# SPEC-07: Casts Service Implementation

## Context

The casts service skeleton (SPEC-03) proved the process starts and the schema is correct. This
spec adds the six handlers that implement the full cast lifecycle: list (with cursor pagination,
FTS5 search, tag filter, pinned filter), create, get by ID, edit body, soft delete, and pin
toggle. The service trusts all inbound requests — auth is enforced at the BFF layer.

## Prerequisites

- SPEC-03 complete (`apps/casts/` builds, `/health` responds, `casts`, `tags`, `casts_fts` tables exist)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/casts/src/handlers/mod.rs` | Re-exports all handler modules |
| `apps/casts/src/handlers/list.rs` | `GET /casts` — pagination, search, tag filter, pinned filter |
| `apps/casts/src/handlers/create.rs` | `POST /casts` — create cast + parse tags |
| `apps/casts/src/handlers/get.rs` | `GET /casts/{id}` — single cast fetch |
| `apps/casts/src/handlers/update.rs` | `PATCH /casts/{id}` — edit body, re-parse tags |
| `apps/casts/src/handlers/delete.rs` | `DELETE /casts/{id}` — soft delete |
| `apps/casts/src/handlers/pin.rs` | `POST /casts/{id}/pin` — toggle pinned flag |
| `apps/casts/src/models.rs` | Updated: `CastWithTags`, pagination response types |

## Content Specification

### Cast object shape (JSON response)

```json
{
  "id": "V1StGXR8_Z5jdHi6B-myT",
  "body": "just vibing in the terminal #rust",
  "chars": 33,
  "tags": ["rust"],
  "created_at": "2026-05-01T14:22:00Z",
  "edited_at": null,
  "pinned": false
}
```

### Tag parsing rule

Hashtags are words matching `#[a-zA-Z0-9_]+` extracted from `body`. They are stored in the
`tags` table on insert/update and returned as `tags: string[]` in every cast response.

### `apps/casts/src/models.rs` — updated

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
pub struct Cast {
    pub id:         String,
    pub body:       String,
    pub chars:      i64,
    pub tags:       Vec<String>,
    pub created_at: String,
    pub edited_at:  Option<String>,
    pub pinned:     bool,
}

#[derive(Debug, Serialize)]
pub struct CastsPage {
    pub casts:       Vec<Cast>,
    pub next_cursor: Option<String>,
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

### `apps/casts/src/handlers/create.rs`

```rust
use actix_web::{post, web, HttpResponse};
use nanoid::nanoid;
use time::OffsetDateTime;

use crate::{db::Db, error::AppError, models::{Cast, CreateCast}};

fn parse_tags(body: &str) -> Vec<String> {
    let re = regex::Regex::new(r"#([a-zA-Z0-9_]+)").expect("valid regex");
    re.captures_iter(body)
        .map(|c| c[1].to_lowercase())
        .collect()
}

#[post("/casts")]
pub async fn create_cast(
    db:   web::Data<Db>,
    body: web::Json<CreateCast>,
) -> Result<HttpResponse, AppError> {
    if body.body.is_empty() || body.body.len() > 500 {
        return Err(AppError::BadRequest("body must be 1–500 chars".into()));
    }

    let id         = nanoid!();
    let chars      = body.body.len() as i64;
    let created_at = OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|e| AppError::Internal(e.into()))?;
    let tags = parse_tags(&body.body);

    sqlx::query!(
        "INSERT INTO casts (id, body, chars, created_at, deleted) VALUES (?, ?, ?, ?, 0)",
        id, body.body, chars, created_at
    )
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    for tag in &tags {
        sqlx::query!(
            "INSERT OR IGNORE INTO tags (cast_id, tag) VALUES (?, ?)",
            id, tag
        )
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    }

    let cast = Cast {
        id,
        body: body.body.clone(),
        chars,
        tags,
        created_at,
        edited_at: None,
        pinned: false,
    };

    Ok(HttpResponse::Created().json(cast))
}
```

> Add `regex = "1"` to `Cargo.toml` for tag parsing.

### `apps/casts/src/handlers/list.rs`

```rust
use actix_web::{get, web, HttpResponse};

use crate::{db::Db, error::AppError, models::{CastQuery, CastsPage}};

#[get("/casts")]
pub async fn list_casts(
    db:    web::Data<Db>,
    query: web::Query<CastQuery>,
) -> Result<HttpResponse, AppError> {
    let limit = query.limit.unwrap_or(30).min(100);

    // Full-text search path
    if let Some(ref q) = query.q {
        let rows = sqlx::query!(
            r#"
            SELECT c.id, c.body, c.chars, c.created_at, c.edited_at, c.pinned
            FROM casts c
            JOIN casts_fts f ON c.rowid = f.rowid
            WHERE f.casts_fts MATCH ?
              AND c.deleted = 0
            ORDER BY c.created_at DESC
            LIMIT ?
            "#,
            q, limit
        )
        .fetch_all(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

        let casts = assemble_casts(&db, rows).await?;
        return Ok(HttpResponse::Ok().json(CastsPage { casts, next_cursor: None }));
    }

    // Standard listing with optional tag and pinned filters + cursor pagination
    let rows = sqlx::query!(
        r#"
        SELECT DISTINCT c.id, c.body, c.chars, c.created_at, c.edited_at, c.pinned
        FROM casts c
        LEFT JOIN tags t ON c.id = t.cast_id
        WHERE c.deleted = 0
          AND (? IS NULL OR c.id < ?)
          AND (? IS NULL OR t.tag = ?)
          AND (? IS NULL OR c.pinned = ?)
        ORDER BY c.created_at DESC
        LIMIT ?
        "#,
        query.cursor, query.cursor,
        query.tag, query.tag,
        query.pinned.map(|p| p as i64), query.pinned.map(|p| p as i64),
        limit + 1
    )
    .fetch_all(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    let has_more = rows.len() as i64 > limit;
    let rows: Vec<_> = rows.into_iter().take(limit as usize).collect();
    let next_cursor = if has_more { rows.last().map(|r| r.id.clone()) } else { None };
    let casts = assemble_casts(&db, rows).await?;

    Ok(HttpResponse::Ok().json(CastsPage { casts, next_cursor }))
}
```

> `assemble_casts` is a helper that fetches `tags` for a batch of cast IDs and joins them.
> Implementation is an N-query loop acceptable for single-user volumes; can be batched later.

### `apps/casts/src/handlers/get.rs`

```rust
use actix_web::{get, web, HttpResponse};

use crate::{db::Db, error::AppError};

#[get("/casts/{id}")]
pub async fn get_cast(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let row = sqlx::query!(
        "SELECT id, body, chars, created_at, edited_at, pinned FROM casts WHERE id = ? AND deleted = 0",
        *id
    )
    .fetch_optional(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?
    .ok_or(AppError::NotFound)?;

    let tags = fetch_tags(&db, &row.id).await?;

    Ok(HttpResponse::Ok().json(crate::models::Cast {
        id:         row.id,
        body:       row.body,
        chars:      row.chars,
        tags,
        created_at: row.created_at,
        edited_at:  row.edited_at,
        pinned:     row.pinned != 0,
    }))
}
```

### `apps/casts/src/handlers/update.rs`

```rust
use actix_web::{patch, web, HttpResponse};
use time::OffsetDateTime;

use crate::{db::Db, error::AppError, models::UpdateCast};

#[patch("/casts/{id}")]
pub async fn update_cast(
    db:   web::Data<Db>,
    id:   web::Path<String>,
    body: web::Json<UpdateCast>,
) -> Result<HttpResponse, AppError> {
    if body.body.is_empty() || body.body.len() > 500 {
        return Err(AppError::BadRequest("body must be 1–500 chars".into()));
    }

    let edited_at = OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|e| AppError::Internal(e.into()))?;
    let chars = body.body.len() as i64;

    let result = sqlx::query!(
        "UPDATE casts SET body = ?, chars = ?, edited_at = ? WHERE id = ? AND deleted = 0",
        body.body, chars, edited_at, *id
    )
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    // Re-sync tags
    sqlx::query!("DELETE FROM tags WHERE cast_id = ?", *id)
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    let tags = crate::handlers::create::parse_tags(&body.body);
    for tag in &tags {
        sqlx::query!("INSERT OR IGNORE INTO tags (cast_id, tag) VALUES (?, ?)", *id, tag)
            .execute(&db.pool)
            .await
            .map_err(|e| AppError::Internal(e.into()))?;
    }

    super::get::get_cast(db, id).await
}
```

### `apps/casts/src/handlers/delete.rs`

```rust
use actix_web::{delete, web, HttpResponse};

use crate::{db::Db, error::AppError};

#[delete("/casts/{id}")]
pub async fn delete_cast(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query!(
        "UPDATE casts SET deleted = 1 WHERE id = ? AND deleted = 0",
        *id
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

### `apps/casts/src/handlers/pin.rs`

```rust
use actix_web::{post, web, HttpResponse};

use crate::{db::Db, error::AppError};

#[post("/casts/{id}/pin")]
pub async fn toggle_pin(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query!(
        "UPDATE casts SET pinned = NOT pinned WHERE id = ? AND deleted = 0",
        *id
    )
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    super::get::get_cast(db, id).await
}
```

### Updated `apps/casts/src/main.rs` — register all handlers

```rust
HttpServer::new(move || {
    App::new()
        .app_data(db.clone())
        .service(health)
        .service(handlers::list::list_casts)
        .service(handlers::create::create_cast)
        .service(handlers::get::get_cast)
        .service(handlers::update::update_cast)
        .service(handlers::delete::delete_cast)
        .service(handlers::pin::toggle_pin)
})
```

## Acceptance Criteria

- [ ] `POST http://localhost:4242/casts` with `{"body":"hello #world"}` returns 201 and a cast object with `"tags":["world"]`
- [ ] `GET http://localhost:4242/casts` returns `{"casts":[…],"next_cursor":null}` (or a cursor if >30 casts)
- [ ] `GET http://localhost:4242/casts?q=hello` returns the cast created above
- [ ] `GET http://localhost:4242/casts?tag=world` returns the cast created above
- [ ] `GET http://localhost:4242/casts/:id` returns the full cast object
- [ ] `PATCH http://localhost:4242/casts/:id` with `{"body":"updated #tag"}` returns 200 with updated body and tags
- [ ] `DELETE http://localhost:4242/casts/:id` returns 204; subsequent `GET /casts/:id` returns 404
- [ ] `POST http://localhost:4242/casts/:id/pin` returns 200 with `"pinned":true`; second call returns `"pinned":false`
- [ ] `GET http://localhost:4242/casts?pinned=true` returns only pinned casts
- [ ] `cargo clippy --manifest-path apps/casts/Cargo.toml -- -W clippy::pedantic` exits 0

## Dependencies

- SPEC-03 (`apps/casts/` skeleton — DB, schema, error types)

## Verification

```bash
cargo run --manifest-path apps/casts/Cargo.toml &
sleep 2

# Create
ID=$(curl -s -X POST http://localhost:4242/casts \
  -H 'Content-Type: application/json' \
  -d '{"body":"hello #world"}' | jq -r .id)

# List
curl -s http://localhost:4242/casts | jq .

# FTS search
curl -s "http://localhost:4242/casts?q=hello" | jq .

# Tag filter
curl -s "http://localhost:4242/casts?tag=world" | jq .

# Edit
curl -s -X PATCH "http://localhost:4242/casts/$ID" \
  -H 'Content-Type: application/json' \
  -d '{"body":"updated body #rust"}' | jq .

# Pin toggle
curl -s -X POST "http://localhost:4242/casts/$ID/pin" | jq .pinned

# Soft delete
curl -s -X DELETE "http://localhost:4242/casts/$ID"
curl -o /dev/null -w "%{http_code}\n" "http://localhost:4242/casts/$ID"
# expect 404

kill %1
```

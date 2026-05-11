use actix_web::{HttpResponse, get, web};
use sqlx::Row;

use crate::{db::Db, error::AppError, models::{CastQuery, CastsPage}};
use super::CastRow;

#[get("/casts")]
pub async fn list_casts(
    db: web::Data<Db>,
    query: web::Query<CastQuery>,
) -> Result<HttpResponse, AppError> {
    let limit_raw = query.limit.unwrap_or(30).min(100);
    let limit = usize::try_from(limit_raw).unwrap_or(30);

    if let Some(ref q) = query.q {
        let rows = sqlx::query(
            r"
            SELECT c.id, c.body, c.chars, c.created_at, c.edited_at, c.pinned
            FROM casts c
            JOIN casts_fts f ON c.rowid = f.rowid
            WHERE f.casts_fts MATCH ?
              AND c.deleted = 0
            ORDER BY c.created_at DESC
            LIMIT ?
            ",
        )
        .bind(q)
        .bind(limit_raw)
        .fetch_all(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

        let rows: Vec<CastRow> = rows
            .into_iter()
            .map(|r| CastRow {
                id: r.get("id"),
                body: r.get("body"),
                chars: r.get("chars"),
                created_at: r.get("created_at"),
                edited_at: r.get("edited_at"),
                pinned: r.get("pinned"),
            })
            .collect();

        let casts = super::assemble_casts(&db, rows).await?;
        return Ok(HttpResponse::Ok().json(CastsPage { casts, next_cursor: None }));
    }

    let rows = sqlx::query(
        r"
        SELECT DISTINCT c.id, c.body, c.chars, c.created_at, c.edited_at, c.pinned
        FROM casts c
        LEFT JOIN tags t ON c.id = t.cast_id
        WHERE c.deleted = 0
          AND (? IS NULL OR c.id < ?)
          AND (? IS NULL OR t.tag = ?)
          AND (? IS NULL OR c.pinned = ?)
        ORDER BY c.created_at DESC
        LIMIT ?
        ",
    )
    .bind(&query.cursor)
    .bind(&query.cursor)
    .bind(&query.tag)
    .bind(&query.tag)
    .bind(query.pinned.map(i64::from))
    .bind(query.pinned.map(i64::from))
    .bind(limit_raw + 1)
    .fetch_all(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    let has_more = rows.len() > limit;
    let rows: Vec<CastRow> = rows
        .into_iter()
        .take(limit)
        .map(|r| CastRow {
            id: r.get("id"),
            body: r.get("body"),
            chars: r.get("chars"),
            created_at: r.get("created_at"),
            edited_at: r.get("edited_at"),
            pinned: r.get("pinned"),
        })
        .collect();

    let next_cursor = if has_more { rows.last().map(|r| r.id.clone()) } else { None };
    let casts = super::assemble_casts(&db, rows).await?;

    Ok(HttpResponse::Ok().json(CastsPage { casts, next_cursor }))
}

pub mod create;
pub mod delete;
pub mod get;
pub mod list;
pub mod pin;
pub mod update;

use sqlx::Row;

use crate::{db::Db, error::AppError, models::Cast};

pub(crate) struct CastRow {
    pub id: String,
    pub body: String,
    pub chars: i64,
    pub created_at: String,
    pub edited_at: Option<String>,
    pub pinned: i64,
}

pub(crate) async fn fetch_tags(db: &Db, cast_id: &str) -> Result<Vec<String>, AppError> {
    let rows = sqlx::query("SELECT tag FROM tags WHERE cast_id = ? ORDER BY tag")
        .bind(cast_id)
        .fetch_all(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    Ok(rows.into_iter().map(|r| r.get::<String, _>("tag")).collect())
}

pub(crate) async fn assemble_casts(db: &Db, rows: Vec<CastRow>) -> Result<Vec<Cast>, AppError> {
    let mut casts = Vec::with_capacity(rows.len());
    for row in rows {
        let tags = fetch_tags(db, &row.id).await?;
        casts.push(Cast {
            id: row.id,
            body: row.body,
            chars: row.chars,
            tags,
            created_at: row.created_at,
            edited_at: row.edited_at,
            pinned: row.pinned != 0,
        });
    }
    Ok(casts)
}

use actix_web::{HttpResponse, get, web};
use sqlx::Row;

use crate::{db::Db, error::AppError, models::Cast};

pub async fn fetch_cast_by_id(db: &Db, id: &str) -> Result<HttpResponse, AppError> {
    let row = sqlx::query(
        "SELECT id, body, chars, created_at, edited_at, pinned FROM casts WHERE id = ? AND deleted = 0",
    )
    .bind(id)
    .fetch_optional(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?
    .ok_or(AppError::NotFound)?;

    let cast_id: String = row.get("id");
    let tags = super::fetch_tags(db, &cast_id).await?;

    Ok(HttpResponse::Ok().json(Cast {
        id: cast_id,
        body: row.get("body"),
        chars: row.get("chars"),
        tags,
        created_at: row.get("created_at"),
        edited_at: row.get("edited_at"),
        pinned: row.get::<i64, _>("pinned") != 0,
    }))
}

#[get("/casts/{id}")]
pub async fn get_cast(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    fetch_cast_by_id(&db, &id).await
}

use actix_web::{HttpResponse, patch, web};
use time::OffsetDateTime;

use crate::{db::Db, error::AppError, models::UpdateCast};

#[patch("/casts/{id}")]
pub async fn update_cast(
    db: web::Data<Db>,
    id: web::Path<String>,
    body: web::Json<UpdateCast>,
) -> Result<HttpResponse, AppError> {
    if body.body.is_empty() || body.body.len() > 500 {
        return Err(AppError::BadRequest("body must be 1–500 chars".into()));
    }

    let edited_at = OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|e| AppError::Internal(e.into()))?;
    let chars = i64::try_from(body.body.len()).expect("validated ≤500");

    let result = sqlx::query(
        "UPDATE casts SET body = ?, chars = ?, edited_at = ? WHERE id = ? AND deleted = 0",
    )
    .bind(&body.body)
    .bind(chars)
    .bind(&edited_at)
    .bind(id.as_str())
    .execute(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    sqlx::query("DELETE FROM tags WHERE cast_id = ?")
        .bind(id.as_str())
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    let tags = crate::handlers::create::parse_tags(&body.body);
    for tag in &tags {
        sqlx::query("INSERT OR IGNORE INTO tags (cast_id, tag) VALUES (?, ?)")
            .bind(id.as_str())
            .bind(tag)
            .execute(&db.pool)
            .await
            .map_err(|e| AppError::Internal(e.into()))?;
    }

    super::get::fetch_cast_by_id(&db, &id).await
}

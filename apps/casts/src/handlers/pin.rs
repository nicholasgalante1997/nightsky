use actix_web::{HttpResponse, post, web};

use crate::{db::Db, error::AppError};

#[post("/casts/{id}/pin")]
pub async fn toggle_pin(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query("UPDATE casts SET pinned = NOT pinned WHERE id = ? AND deleted = 0")
        .bind(id.as_str())
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    super::get::fetch_cast_by_id(&db, &id).await
}

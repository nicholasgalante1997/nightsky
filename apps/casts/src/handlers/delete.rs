use actix_web::{HttpResponse, delete, web};

use crate::{db::Db, error::AppError};

#[delete("/casts/{id}")]
pub async fn delete_cast(
    db: web::Data<Db>,
    id: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query("UPDATE casts SET deleted = 1 WHERE id = ? AND deleted = 0")
        .bind(id.as_str())
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    Ok(HttpResponse::NoContent().finish())
}

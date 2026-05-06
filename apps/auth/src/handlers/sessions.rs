use actix_web::{get, web, HttpResponse};

use crate::{db::Db, error::AppError};

#[get("/sessions/{jti}")]
pub async fn get_session(
    db:  web::Data<Db>,
    jti: web::Path<String>,
) -> Result<HttpResponse, AppError> {
    let row = sqlx::query(
        "SELECT jti FROM sessions WHERE jti = ? AND expires_at > datetime('now')",
    )
    .bind(jti.as_str())
    .fetch_optional(&db.pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;

    match row {
        Some(_) => Ok(HttpResponse::Ok().json(serde_json::json!({ "active": true }))),
        None    => Err(AppError::NotFound),
    }
}

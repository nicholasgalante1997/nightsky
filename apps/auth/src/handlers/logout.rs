use actix_web::{post, web, HttpResponse};

use crate::{db::Db, error::AppError, models::LogoutRequest};

#[post("/logout")]
pub async fn logout(
    db:   web::Data<Db>,
    body: web::Json<LogoutRequest>,
) -> Result<HttpResponse, AppError> {
    let result = sqlx::query("DELETE FROM sessions WHERE jti = ?")
        .bind(&body.jti)
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    Ok(HttpResponse::NoContent().finish())
}

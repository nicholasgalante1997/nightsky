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
    let ttl = i64::try_from(cfg.jwt_ttl_days).unwrap_or(30);
    let exp = now + time::Duration::days(ttl);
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

    sqlx::query("INSERT INTO sessions (jti, expires_at) VALUES (?, ?)")
        .bind(&jti)
        .bind(&expires_at)
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    sqlx::query("DELETE FROM sessions WHERE expires_at < datetime('now')")
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    Ok(HttpResponse::Ok().json(LoginResponse { token }))
}

use actix_web::{HttpResponse, post, web};
use nanoid::nanoid;
use time::OffsetDateTime;

use crate::{db::Db, error::AppError, models::{Cast, CreateCast}};

pub fn parse_tags(body: &str) -> Vec<String> {
    let re = regex::Regex::new(r"#([a-zA-Z0-9_]+)").expect("valid regex");
    re.captures_iter(body)
        .map(|c| c[1].to_lowercase())
        .collect()
}

#[post("/casts")]
pub async fn create_cast(
    db: web::Data<Db>,
    body: web::Json<CreateCast>,
) -> Result<HttpResponse, AppError> {
    if body.body.is_empty() || body.body.len() > 500 {
        return Err(AppError::BadRequest("body must be 1–500 chars".into()));
    }

    let id = nanoid!();
    let chars = i64::try_from(body.body.len()).expect("validated ≤500");
    let created_at = OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|e| AppError::Internal(e.into()))?;
    let tags = parse_tags(&body.body);

    sqlx::query("INSERT INTO casts (id, body, chars, created_at, deleted) VALUES (?, ?, ?, ?, 0)")
        .bind(&id)
        .bind(&body.body)
        .bind(chars)
        .bind(&created_at)
        .execute(&db.pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    for tag in &tags {
        sqlx::query("INSERT OR IGNORE INTO tags (cast_id, tag) VALUES (?, ?)")
            .bind(&id)
            .bind(tag)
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

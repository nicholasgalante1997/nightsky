use actix_web::{HttpResponse, ResponseError};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("not found")]
    NotFound,
    #[error("bad request: {0}")]
    BadRequest(String),
    #[error("internal error")]
    Internal(#[from] anyhow::Error),
}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let body = serde_json::json!({ "error": self.to_string() });
        match self {
            Self::NotFound => HttpResponse::NotFound().json(body),
            Self::BadRequest(_) => HttpResponse::BadRequest().json(body),
            Self::Internal(_) => HttpResponse::InternalServerError().json(body),
        }
    }
}

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
pub struct Cast {
    pub id: String,
    pub body: String,
    pub chars: i64,
    pub tags: Vec<String>,
    pub created_at: String,
    pub edited_at: Option<String>,
    pub pinned: bool,
}

#[derive(Debug, Serialize)]
pub struct CastsPage {
    pub casts: Vec<Cast>,
    pub next_cursor: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateCast {
    pub body: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateCast {
    pub body: String,
}

#[derive(Debug, Deserialize)]
pub struct CastQuery {
    pub cursor: Option<String>,
    pub limit: Option<i64>,
    pub q: Option<String>,
    pub tag: Option<String>,
    pub pinned: Option<bool>,
}

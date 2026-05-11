#![warn(clippy::pedantic)]

mod config;
mod db;
mod error;
mod handlers;
mod models;

use actix_web::{App, HttpResponse, HttpServer, get, web};
use tracing_subscriber::EnvFilter;

#[get("/health")]
async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok" }))
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();

    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env())
        .init();

    let cfg = config::Config::from_env()?;
    let db = web::Data::new(db::Db::connect(&cfg.db_path).await?);
    let host = cfg.host.clone();
    let port = cfg.port;

    HttpServer::new(move || {
        App::new()
            .app_data(db.clone())
            .service(health)
            .service(handlers::list::list_casts)
            .service(handlers::create::create_cast)
            .service(handlers::get::get_cast)
            .service(handlers::update::update_cast)
            .service(handlers::delete::delete_cast)
            .service(handlers::pin::toggle_pin)
    })
    .bind((host.as_str(), port))?
    .run()
    .await?;

    Ok(())
}

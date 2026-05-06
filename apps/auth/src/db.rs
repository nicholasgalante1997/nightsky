use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};

pub struct Db {
    pub pool: SqlitePool,
}

impl Db {
    pub async fn connect(db_path: &str) -> anyhow::Result<Self> {
        let url = format!("sqlite:{db_path}?mode=rwc");
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect(&url)
            .await?;

        sqlx::migrate!("./migrations").run(&pool).await?;

        Ok(Self { pool })
    }
}

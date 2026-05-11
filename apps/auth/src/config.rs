use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub db_path: String,
    pub username: String,
    pub password_hash: String,
    pub jwt_secret: String,
    pub jwt_ttl_days: u64,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            host: env::var("MONOLOGUE_AUTH_HOST").unwrap_or_else(|_| "127.0.0.1".into()),
            port: env::var("MONOLOGUE_AUTH_PORT")
                .unwrap_or_else(|_| "4241".into())
                .parse()?,
            db_path: env::var("MONOLOGUE_AUTH_DB_PATH").unwrap_or_else(|_| "./auth.db".into()),
            username: env::var("MONOLOGUE_USERNAME")?,
            password_hash: env::var("MONOLOGUE_PASSWORD_HASH")?,
            jwt_secret: env::var("MONOLOGUE_JWT_SECRET")?,
            jwt_ttl_days: env::var("MONOLOGUE_JWT_TTL_DAYS")
                .unwrap_or_else(|_| "30".into())
                .parse()?,
        })
    }
}

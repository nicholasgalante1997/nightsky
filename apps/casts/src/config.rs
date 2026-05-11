use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub db_path: String,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            host: env::var("MONOLOGUE_CASTS_HOST").unwrap_or_else(|_| "127.0.0.1".into()),
            port: env::var("MONOLOGUE_CASTS_PORT")
                .unwrap_or_else(|_| "4242".into())
                .parse()?,
            db_path: env::var("MONOLOGUE_CASTS_DB_PATH").unwrap_or_else(|_| "./casts.db".into()),
        })
    }
}

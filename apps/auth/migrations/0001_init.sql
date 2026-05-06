CREATE TABLE IF NOT EXISTS sessions (
  jti        TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL   -- ISO 8601 UTC
);

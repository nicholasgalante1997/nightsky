CREATE TABLE IF NOT EXISTS casts (
  id         TEXT PRIMARY KEY,            -- nanoid (21 chars)
  body       TEXT NOT NULL,
  chars      INTEGER NOT NULL,            -- cached body.len()
  created_at TEXT NOT NULL,              -- ISO 8601 UTC
  edited_at  TEXT,                        -- ISO 8601 UTC, nullable
  deleted    INTEGER NOT NULL DEFAULT 0,  -- soft delete flag
  pinned     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tags (
  cast_id TEXT NOT NULL REFERENCES casts(id) ON DELETE CASCADE,
  tag     TEXT NOT NULL,
  PRIMARY KEY (cast_id, tag)
);

CREATE VIRTUAL TABLE IF NOT EXISTS casts_fts USING fts5(
  body,
  content='casts',
  content_rowid='rowid'
);

-- Keep FTS in sync
CREATE TRIGGER IF NOT EXISTS casts_ai AFTER INSERT ON casts BEGIN
  INSERT INTO casts_fts(rowid, body) VALUES (new.rowid, new.body);
END;

CREATE TRIGGER IF NOT EXISTS casts_au AFTER UPDATE ON casts BEGIN
  INSERT INTO casts_fts(casts_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
  INSERT INTO casts_fts(rowid, body) VALUES (new.rowid, new.body);
END;

CREATE TRIGGER IF NOT EXISTS casts_ad AFTER DELETE ON casts BEGIN
  INSERT INTO casts_fts(casts_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
END;

use rusqlite::{Connection, Result};

const SCHEMA: &str = r#"
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS clips (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    content_hash    TEXT NOT NULL UNIQUE,
    content_type    TEXT NOT NULL CHECK (content_type IN ('text', 'html', 'image', 'files')),
    text_content    TEXT,
    html_content    TEXT,
    media_path      TEXT,
    thumb_path      TEXT,
    char_count      INTEGER DEFAULT 0,
    title           TEXT NOT NULL,
    title_source    TEXT NOT NULL DEFAULT 'local' CHECK (title_source IN ('local', 'ai', 'user')),
    category        TEXT NOT NULL DEFAULT 'note',
    is_secret       INTEGER NOT NULL DEFAULT 0,
    secret_type     TEXT,
    source_app      TEXT,
    source_window   TEXT,
    source_url      TEXT,
    is_pinned       INTEGER NOT NULL DEFAULT 0,
    copy_count      INTEGER NOT NULL DEFAULT 1,
    created_at      INTEGER NOT NULL,
    last_copied_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_clips_last_copied ON clips(is_pinned DESC, last_copied_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_category ON clips(category);
CREATE INDEX IF NOT EXISTS idx_clips_source_app ON clips(source_app);
CREATE INDEX IF NOT EXISTS idx_clips_secret ON clips(is_secret) WHERE is_secret = 1;

CREATE TABLE IF NOT EXISTS tags (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS clip_tags (
    clip_id INTEGER NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
    tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (clip_id, tag_id)
);

CREATE TABLE IF NOT EXISTS copy_events (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    clip_id      INTEGER NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
    copied_at    INTEGER NOT NULL,
    source_app   TEXT,
    source_window TEXT
);

CREATE INDEX IF NOT EXISTS idx_copy_events_clip ON copy_events(clip_id, copied_at DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS clips_fts USING fts5(
    title,
    text_content,
    source_app,
    source_window,
    source_url,
    category,
    content='clips',
    content_rowid='id',
    tokenize='unicode61'
);

CREATE TRIGGER IF NOT EXISTS clips_ai AFTER INSERT ON clips BEGIN
    INSERT INTO clips_fts(rowid, title, text_content, source_app, source_window, source_url, category)
    VALUES (new.id, new.title, COALESCE(new.text_content, ''), COALESCE(new.source_app, ''),
            COALESCE(new.source_window, ''), COALESCE(new.source_url, ''), new.category);
END;

CREATE TRIGGER IF NOT EXISTS clips_ad AFTER DELETE ON clips BEGIN
    INSERT INTO clips_fts(clips_fts, rowid, title, text_content, source_app, source_window, source_url, category)
    VALUES ('delete', old.id, old.title, COALESCE(old.text_content, ''), COALESCE(old.source_app, ''),
            COALESCE(old.source_window, ''), COALESCE(old.source_url, ''), old.category);
END;

CREATE TRIGGER IF NOT EXISTS clips_au AFTER UPDATE ON clips BEGIN
    INSERT INTO clips_fts(clips_fts, rowid, title, text_content, source_app, source_window, source_url, category)
    VALUES ('delete', old.id, old.title, COALESCE(old.text_content, ''), COALESCE(old.source_app, ''),
            COALESCE(old.source_window, ''), COALESCE(old.source_url, ''), old.category);
    INSERT INTO clips_fts(rowid, title, text_content, source_app, source_window, source_url, category)
    VALUES (new.id, new.title, COALESCE(new.text_content, ''), COALESCE(new.source_app, ''),
            COALESCE(new.source_window, ''), COALESCE(new.source_url, ''), new.category);
END;

"#;

pub fn open(path: &std::path::Path) -> Result<Connection> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).ok();
    }
    let conn = Connection::open(path)?;
    conn.busy_timeout(std::time::Duration::from_millis(4000))?;
    conn.execute_batch(SCHEMA)?;
    migrate(&conn)?;
    Ok(conn)
}

pub fn open_in_memory() -> Result<Connection> {
    let conn = Connection::open_in_memory()?;
    conn.execute_batch(SCHEMA)?;
    migrate(&conn)?;
    Ok(conn)
}

/// Schema v1 is the baseline. Keep future migrations additive and only bump
/// `user_version` after the corresponding statements succeed, so reopening an
/// old database never rewinds the version.
fn migrate(conn: &Connection) -> Result<()> {
    let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 1 {
        conn.execute_batch("PRAGMA user_version = 1;")?;
    }
    Ok(())
}

pub fn checkpoint(conn: &Connection) -> Result<()> {
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrate_does_not_rewind_user_version() {
        let conn = open_in_memory().unwrap();
        conn.execute_batch("PRAGMA user_version = 7;").unwrap();
        migrate(&conn).unwrap();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        assert_eq!(version, 7);
    }

    #[test]
    fn schema_bootstraps_fts() {
        let conn = open_in_memory().expect("schema");
        conn.execute(
            "INSERT INTO clips (content_hash, content_type, title, category, created_at, last_copied_at)
             VALUES ('abc', 'text', 'Gemini API Key', 'other', 1, 1)",
            [],
        )
        .expect("insert");
        let count: i64 = conn
            .query_row(
                "SELECT count(*) FROM clips_fts WHERE clips_fts MATCH 'gemini'",
                [],
                |r| r.get(0),
            )
            .expect("fts query");
        assert_eq!(count, 1);
    }
}

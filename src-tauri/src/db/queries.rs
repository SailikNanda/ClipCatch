use crate::config::StoragePaths;
use crate::media;
use crate::models::{
    AiSource, ClipDetail, ClipItem, FacetCount, Facets, NewClip, UpsertResult,
};
use rusqlite::types::Value;
use rusqlite::{params, params_from_iter, Connection, Row};
use std::path::Path;

const ITEM_COLUMNS: &str = "c.id, c.content_type, c.title, c.title_source, c.category, c.is_secret,
    c.secret_type, c.source_app, c.source_window, c.source_url, c.is_pinned, c.copy_count,
    c.char_count, c.text_content, c.thumb_path, c.media_path, c.created_at, c.last_copied_at,
    COALESCE((SELECT GROUP_CONCAT(t.name, char(31)) FROM clip_tags ct JOIN tags t ON t.id = ct.tag_id WHERE ct.clip_id = c.id), '') AS tag_list";

pub fn fts_query(raw: &str) -> Option<String> {
    let tokens: Vec<String> = raw
        // `unicode61` indexes punctuation as a token separator, so split the
        // query the same way instead of gluing `my_var` into `myvar`.
        .split(|c: char| !c.is_alphanumeric())
        .filter(|piece| !piece.is_empty())
        .map(|piece| format!("{}*", piece.to_lowercase()))
        .take(8)
        .collect();
    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" "))
    }
}

fn like_fallback(raw: &str) -> String {
    let escaped = raw
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{}%", escaped)
}

pub struct ListQuery<'a> {
    pub query: Option<&'a str>,
    pub collection: Option<&'a str>,
    pub source_app: Option<&'a str>,
    pub tag: Option<&'a str>,
    pub pinned_only: bool,
    pub limit: i64,
    pub offset: i64,
    pub today_start: i64,
}

pub fn list_clips(
    conn: &Connection,
    paths: Option<&StoragePaths>,
    query: &ListQuery<'_>,
) -> rusqlite::Result<Vec<ClipItem>> {
    let mut sql = format!("SELECT {ITEM_COLUMNS} FROM clips c WHERE 1 = 1");
    let mut values: Vec<Value> = Vec::new();

    if let Some(raw) = query.query.filter(|q| !q.trim().is_empty()) {
        if let Some(fts) = fts_query(raw) {
            sql.push_str(" AND c.id IN (SELECT rowid FROM clips_fts WHERE clips_fts MATCH ?)");
            values.push(Value::Text(fts));
        } else {
            let pattern = like_fallback(raw.trim());
            sql.push_str(" AND (c.title LIKE ? ESCAPE '\\' OR c.text_content LIKE ? ESCAPE '\\')");
            values.push(Value::Text(pattern.clone()));
            values.push(Value::Text(pattern));
        }
    }

    if query.pinned_only || matches!(query.collection, Some("pinned")) {
        sql.push_str(" AND c.is_pinned = 1");
    }

    match query.collection.unwrap_or("all") {
        "today" => {
            sql.push_str(" AND c.last_copied_at >= ?");
            values.push(Value::Integer(query.today_start));
        }
        "secrets" => sql.push_str(" AND c.is_secret = 1"),
        "code" => sql.push_str(" AND c.category = 'code'"),
        "links" => sql.push_str(" AND c.category = 'link'"),
        "images" => sql.push_str(" AND c.content_type = 'image'"),
        "files" => sql.push_str(" AND c.content_type = 'files'"),
        _ => {}
    }

    if let Some(app) = query.source_app.filter(|s| !s.trim().is_empty()) {
        sql.push_str(" AND c.source_app = ?");
        values.push(Value::Text(app.to_string()));
    }

    if let Some(tag) = query.tag.filter(|s| !s.trim().is_empty()) {
        sql.push_str(
            " AND EXISTS (SELECT 1 FROM clip_tags ct JOIN tags t ON t.id = ct.tag_id WHERE ct.clip_id = c.id AND t.name = ? COLLATE NOCASE)",
        );
        values.push(Value::Text(tag.to_string()));
    }

    sql.push_str(" ORDER BY c.is_pinned DESC, c.last_copied_at DESC, c.id DESC LIMIT ? OFFSET ?");
    values.push(Value::Integer(query.limit.clamp(1, 250)));
    values.push(Value::Integer(query.offset.max(0)));

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(values), |row| row_to_item(row, paths))?;
    rows.collect()
}

pub fn get_clip(
    conn: &Connection,
    paths: Option<&StoragePaths>,
    id: i64,
) -> rusqlite::Result<Option<ClipItem>> {
    let sql = format!("SELECT {ITEM_COLUMNS} FROM clips c WHERE c.id = ?1");
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(row_to_item(row, paths)?))
    } else {
        Ok(None)
    }
}

pub fn get_detail(
    conn: &Connection,
    paths: &StoragePaths,
    id: i64,
) -> rusqlite::Result<Option<ClipDetail>> {
    let Some(item) = get_clip(conn, Some(paths), id)? else {
        return Ok(None);
    };
    let mut stmt = conn.prepare("SELECT text_content, html_content, media_path FROM clips WHERE id = ?1")?;
    let mut rows = stmt.query(params![id])?;
    let Some(row) = rows.next()? else {
        return Ok(None);
    };
    let text_content: Option<String> = row.get(0)?;
    let html_content: Option<String> = row.get(1)?;
    let media_path: Option<String> = row.get(2)?;
    let media_data_url = if item.content_type == "image" {
        media::data_url(paths, media_path.as_deref())
    } else {
        None
    };
    Ok(Some(ClipDetail {
        clip: item,
        text_content,
        html_content,
        media_path,
        media_data_url,
    }))
}

pub fn insert_or_touch(
    conn: &Connection,
    new: &NewClip,
    pin: bool,
    now: i64,
) -> rusqlite::Result<UpsertResult> {
    let existing: Option<(i64, i64)> = {
        let mut stmt = conn.prepare("SELECT id, is_pinned FROM clips WHERE content_hash = ?1")?;
        let mut rows = stmt.query(params![new.content_hash])?;
        if let Some(row) = rows.next()? {
            Some((row.get(0)?, row.get(1)?))
        } else {
            None
        }
    };

    if let Some((id, existing_pinned)) = existing {
        let pinned = existing_pinned != 0 || pin;
        conn.execute(
            "UPDATE clips SET last_copied_at = ?1,
                copy_count = copy_count + 1,
                source_app = COALESCE(?2, source_app),
                source_window = COALESCE(?3, source_window),
                source_url = COALESCE(?4, source_url),
                is_pinned = ?5
             WHERE id = ?6",
            params![
                now,
                new.source_app,
                new.source_window,
                new.source_url,
                if pinned { 1 } else { 0 },
                id
            ],
        )?;
        conn.execute(
            "INSERT INTO copy_events (clip_id, copied_at, source_app, source_window) VALUES (?1, ?2, ?3, ?4)",
            params![id, now, new.source_app, new.source_window],
        )?;
        return Ok(UpsertResult {
            id,
            inserted: false,
            pinned,
        });
    }

    conn.execute(
        "INSERT INTO clips (
            content_hash, content_type, text_content, html_content, media_path, thumb_path,
            char_count, title, title_source, category, is_secret, secret_type, source_app,
            source_window, source_url, is_pinned, copy_count, created_at, last_copied_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 1, ?17, ?17)",
        params![
            new.content_hash,
            new.content_type,
            new.text_content,
            new.html_content,
            new.media_path,
            new.thumb_path,
            new.char_count,
            new.title,
            new.title_source,
            new.category,
            if new.is_secret { 1 } else { 0 },
            new.secret_type,
            new.source_app,
            new.source_window,
            new.source_url,
            if pin { 1 } else { 0 },
            now
        ],
    )?;
    let id = conn.last_insert_rowid();
    conn.execute(
        "INSERT INTO copy_events (clip_id, copied_at, source_app, source_window) VALUES (?1, ?2, ?3, ?4)",
        params![id, now, new.source_app, new.source_window],
    )?;
    Ok(UpsertResult {
        id,
        inserted: true,
        pinned: pin,
    })
}

pub fn update_meta(
    conn: &Connection,
    id: i64,
    title: Option<&str>,
    tags: Option<&[String]>,
    is_pinned: Option<bool>,
) -> rusqlite::Result<bool> {
    let tx = conn.unchecked_transaction()?;
    let mut changed = false;

    if let Some(title) = title {
        let trimmed = title.trim();
        if !trimmed.is_empty() {
            tx.execute(
                "UPDATE clips SET title = ?1, title_source = 'user' WHERE id = ?2",
                params![trimmed, id],
            )?;
            changed = true;
        }
    }

    if let Some(pinned) = is_pinned {
        tx.execute(
            "UPDATE clips SET is_pinned = ?1 WHERE id = ?2",
            params![if pinned { 1 } else { 0 }, id],
        )?;
        changed = true;
    }

    if let Some(tags) = tags {
        set_tags(&tx, id, tags)?;
        changed = true;
    }

    tx.commit()?;
    Ok(changed)
}

pub fn apply_ai_title(
    conn: &Connection,
    id: i64,
    title: &str,
    category: &str,
    tags: &[String],
) -> rusqlite::Result<()> {
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE clips SET title = ?1, category = ?2, title_source = 'ai' WHERE id = ?3",
        params![title, category, id],
    )?;
    let existing = get_tags(&tx, id)?;
    let mut merged = existing;
    for tag in tags {
        let normalized = tag.trim().to_lowercase();
        if !normalized.is_empty() && !merged.iter().any(|t| t.eq_ignore_ascii_case(&normalized)) {
            merged.push(normalized);
        }
    }
    merged.truncate(8);
    set_tags(&tx, id, &merged)?;
    tx.commit()?;
    Ok(())
}

/// Persist a secret detected at send time so later AI requests and exports
/// treat the clip as sensitive even if it was stored before the rule existed.
pub fn mark_secret(conn: &Connection, id: i64, secret_type: &str) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE clips SET is_secret = 1, secret_type = ?1 WHERE id = ?2",
        params![secret_type, id],
    )?;
    Ok(())
}

fn get_tags(conn: &Connection, clip_id: i64) -> rusqlite::Result<Vec<String>> {
    let mut stmt = conn.prepare(
        "SELECT t.name FROM tags t JOIN clip_tags ct ON ct.tag_id = t.id WHERE ct.clip_id = ?1 ORDER BY t.name",
    )?;
    let rows = stmt.query_map(params![clip_id], |row| row.get::<_, String>(0))?;
    rows.collect()
}

fn set_tags(conn: &Connection, clip_id: i64, tags: &[String]) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM clip_tags WHERE clip_id = ?1", params![clip_id])?;
    let mut seen = std::collections::HashSet::new();
    for raw in tags.iter().take(12) {
        let name = raw.trim().to_lowercase();
        if name.is_empty() || name.len() > 32 || !seen.insert(name.clone()) {
            continue;
        }
        conn.execute("INSERT OR IGNORE INTO tags (name) VALUES (?1)", params![name])?;
        let tag_id: i64 =
            conn.query_row("SELECT id FROM tags WHERE name = ?1", params![name], |r| r.get(0))?;
        conn.execute(
            "INSERT OR IGNORE INTO clip_tags (clip_id, tag_id) VALUES (?1, ?2)",
            params![clip_id, tag_id],
        )?;
    }
    conn.execute(
        "DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM clip_tags)",
        [],
    )?;
    Ok(())
}

pub fn get_facets(
    conn: &Connection,
    today_start: i64,
) -> rusqlite::Result<Facets> {
    let (total, pinned, secrets, images, code, links): (i64, i64, i64, i64, i64, i64) = conn
        .query_row(
            "SELECT COUNT(*),
                COALESCE(SUM(CASE WHEN is_pinned = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN is_secret = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN content_type = 'image' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN category = 'code' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN category = 'link' THEN 1 ELSE 0 END), 0)
             FROM clips",
            [],
            |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                ))
            },
        )?;

    let today: i64 = conn.query_row(
        "SELECT COUNT(*) FROM clips WHERE last_copied_at >= ?1",
        params![today_start],
        |row| row.get(0),
    )?;

    let mut source_stmt = conn.prepare(
        "SELECT source_app, COUNT(*) FROM clips
         WHERE source_app IS NOT NULL AND source_app <> ''
         GROUP BY source_app ORDER BY COUNT(*) DESC, source_app ASC LIMIT 12",
    )?;
    let source_apps = source_stmt
        .query_map([], |row| {
            Ok(FacetCount {
                name: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut tag_stmt = conn.prepare(
        "SELECT t.name, COUNT(ct.clip_id) FROM tags t
         JOIN clip_tags ct ON ct.tag_id = t.id
         GROUP BY t.id ORDER BY COUNT(ct.clip_id) DESC, t.name ASC LIMIT 18",
    )?;
    let tags = tag_stmt
        .query_map([], |row| {
            Ok(FacetCount {
                name: row.get(0)?,
                count: row.get(1)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(Facets {
        total,
        pinned,
        secrets,
        today,
        images,
        code,
        links,
        source_apps,
        tags,
    })
}

pub fn get_ai_source(conn: &Connection, id: i64) -> rusqlite::Result<Option<AiSource>> {
    let mut stmt = conn.prepare(
        "SELECT id, content_type, text_content, html_content, source_app, source_window,
                source_url, is_secret, secret_type
         FROM clips WHERE id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(AiSource {
            id: row.get(0)?,
            content_type: row.get(1)?,
            text_content: row.get(2)?,
            html_content: row.get(3)?,
            source_app: row.get(4)?,
            source_window: row.get(5)?,
            source_url: row.get(6)?,
            is_secret: row.get::<_, i64>(7)? != 0,
            secret_type: row.get(8)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn recent_local_clip_ids(conn: &Connection, limit: i64) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare(
        "SELECT id FROM clips
         WHERE title_source = 'local' AND content_type IN ('text', 'html')
         ORDER BY last_copied_at DESC LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit], |row| row.get(0))?;
    rows.collect()
}

pub fn get_content_hash(conn: &Connection, id: i64) -> rusqlite::Result<Option<String>> {
    let mut stmt = conn.prepare("SELECT content_hash FROM clips WHERE id = ?1")?;
    let mut rows = stmt.query(params![id])?;
    if let Some(row) = rows.next()? {
        Ok(Some(row.get(0)?))
    } else {
        Ok(None)
    }
}

pub fn record_copy(conn: &Connection, id: i64, now: i64) -> rusqlite::Result<bool> {
    let changed = conn.execute(
        "UPDATE clips SET last_copied_at = ?1, copy_count = copy_count + 1 WHERE id = ?2",
        params![now, id],
    )?;
    if changed > 0 {
        conn.execute(
            "INSERT INTO copy_events (clip_id, copied_at, source_app, source_window)
             SELECT id, ?1, source_app, source_window FROM clips WHERE id = ?2",
            params![now, id],
        )?;
    }
    Ok(changed > 0)
}

pub fn delete_clip(
    conn: &Connection,
    id: i64,
) -> rusqlite::Result<Option<(Option<String>, Option<String>)>> {
    let media_paths: Option<(Option<String>, Option<String>)> = {
        let mut stmt = conn.prepare("SELECT media_path, thumb_path FROM clips WHERE id = ?1")?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            Some((row.get(0)?, row.get(1)?))
        } else {
            None
        }
    };
    conn.execute("DELETE FROM clips WHERE id = ?1", params![id])?;
    Ok(media_paths)
}

pub fn clear_unpinned(conn: &Connection) -> rusqlite::Result<Vec<(Option<String>, Option<String>)>> {
    let media_paths = {
        let mut stmt = conn.prepare(
            "SELECT media_path, thumb_path FROM clips WHERE is_pinned = 0",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, Option<String>>(0)?, row.get::<_, Option<String>>(1)?))
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };
    conn.execute("DELETE FROM clips WHERE is_pinned = 0", [])?;
    Ok(media_paths)
}

pub fn prune_unpinned(
    conn: &Connection,
    before: i64,
) -> rusqlite::Result<Vec<(Option<String>, Option<String>)>> {
    let media_paths = {
        let mut stmt = conn.prepare(
            "SELECT media_path, thumb_path FROM clips WHERE is_pinned = 0 AND last_copied_at < ?1",
        )?;
        let rows = stmt.query_map(params![before], |row| {
            Ok((row.get::<_, Option<String>>(0)?, row.get::<_, Option<String>>(1)?))
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };
    conn.execute(
        "DELETE FROM clips WHERE is_pinned = 0 AND last_copied_at < ?1",
        params![before],
    )?;
    Ok(media_paths)
}

pub fn clear_all(conn: &Connection) -> rusqlite::Result<Vec<(Option<String>, Option<String>)>> {
    let media_paths = {
        let mut stmt = conn.prepare("SELECT media_path, thumb_path FROM clips")?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, Option<String>>(0)?, row.get::<_, Option<String>>(1)?))
        })?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };
    conn.execute("DELETE FROM clips", [])?;
    Ok(media_paths)
}

fn row_to_item(row: &Row<'_>, paths: Option<&StoragePaths>) -> rusqlite::Result<ClipItem> {
    let content_type: String = row.get("content_type")?;
    let text_content: Option<String> = row.get("text_content")?;
    let thumb_path: Option<String> = row.get("thumb_path")?;
    let media_path: Option<String> = row.get("media_path")?;
    let tag_list: String = row.get("tag_list")?;
    let tags = tag_list
        .split('\u{1f}')
        .filter(|t| !t.is_empty())
        .map(|t| t.to_string())
        .collect::<Vec<_>>();
    let mut tags = tags;
    tags.sort();

    let mut preview = build_preview(text_content.as_deref().unwrap_or(""), &content_type);
    if content_type == "image" {
        preview = String::new();
    }

    let thumb_data_url = if content_type == "image" {
        paths.and_then(|p| media::data_url(p, thumb_path.as_deref()))
    } else {
        None
    };

    let has_media = paths
        .map(|p| media::relative_exists(p, media_path.as_deref()))
        .unwrap_or_else(|| media_path.is_some());

    Ok(ClipItem {
        id: row.get("id")?,
        content_type,
        title: row.get("title")?,
        title_source: row.get("title_source")?,
        category: row.get("category")?,
        is_secret: row.get::<_, i64>("is_secret")? != 0,
        secret_type: row.get("secret_type")?,
        source_app: row.get("source_app")?,
        source_window: row.get("source_window")?,
        source_url: row.get("source_url")?,
        is_pinned: row.get::<_, i64>("is_pinned")? != 0,
        copy_count: row.get("copy_count")?,
        char_count: row.get("char_count")?,
        preview,
        thumb_data_url,
        has_media,
        tags,
        created_at: row.get("created_at")?,
        last_copied_at: row.get("last_copied_at")?,
    })
}

fn build_preview(text: &str, content_type: &str) -> String {
    if content_type == "files" {
        if let Ok(paths) = serde_json::from_str::<Vec<String>>(text) {
            let names = paths
                .iter()
                .take(4)
                .map(|p| {
                    Path::new(p)
                        .file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_else(|| p.clone())
                })
                .collect::<Vec<_>>();
            let more = paths.len().saturating_sub(names.len());
            let joined = names.join("  ·  ");
            return if more > 0 {
                format!("{joined}  +{more} more")
            } else {
                joined
            };
        }
    }
    let cleaned: String = text
        .chars()
        .map(|c| if c.is_control() && c != '\n' && c != '\t' { ' ' } else { c })
        .take(420)
        .collect();
    cleaned.trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::schema::open_in_memory;

    fn new_clip(hash: &str, title: &str, text: &str) -> NewClip {
        NewClip {
            content_hash: hash.to_string(),
            content_type: "text".to_string(),
            text_content: Some(text.to_string()),
            html_content: None,
            media_path: None,
            thumb_path: None,
            char_count: text.len() as i64,
            title: title.to_string(),
            title_source: "local".to_string(),
            category: "note".to_string(),
            is_secret: false,
            secret_type: None,
            source_app: Some("chrome.exe".to_string()),
            source_window: Some("Docs - Google Chrome".to_string()),
            source_url: None,
        }
    }

    #[test]
    fn insert_then_dedupe_bumps_count() {
        let conn = open_in_memory().unwrap();
        let clip = new_clip("h1", "Docs Link", "https://example.com");
        let first = insert_or_touch(&conn, &clip, false, 1000).unwrap();
        assert!(first.inserted);
        let second = insert_or_touch(&conn, &clip, true, 2000).unwrap();
        assert!(!second.inserted);
        assert_eq!(first.id, second.id);
        assert!(second.pinned);
        let (count, pinned): (i64, i64) = conn
            .query_row("SELECT copy_count, is_pinned FROM clips WHERE id = ?1", params![first.id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        assert_eq!(count, 2);
        assert_eq!(pinned, 1);
    }

    #[test]
    fn search_matches_title_and_content() {
        let conn = open_in_memory().unwrap();
        insert_or_touch(&conn, &new_clip("a", "Gemini API Key", "AIzaSy secret"), false, 1).unwrap();
        insert_or_touch(&conn, &new_clip("b", "Rust Code", "fn main() { println!(\"hi\"); }"), false, 2).unwrap();
        let q = ListQuery {
            query: Some("gemini"),
            collection: None,
            source_app: None,
            tag: None,
            pinned_only: false,
            limit: 20,
            offset: 0,
            today_start: 0,
        };
        let rows = list_clips(&conn, None, &q).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].title, "Gemini API Key");

        let q = ListQuery {
            query: Some("println"),
            ..q
        };
        let rows = list_clips(&conn, None, &q).unwrap();
        assert_eq!(rows.len(), 1);
    }

    #[test]
    fn search_splits_punctuation_like_the_tokenizer() {
        let conn = open_in_memory().unwrap();
        insert_or_touch(
            &conn,
            &new_clip("p", "Project notes", "Visit example.com and inspect my_var today"),
            false,
            1,
        )
        .unwrap();
        let q = ListQuery {
            query: Some("example.com"),
            collection: None,
            source_app: None,
            tag: None,
            pinned_only: false,
            limit: 20,
            offset: 0,
            today_start: 0,
        };
        assert_eq!(list_clips(&conn, None, &q).unwrap().len(), 1);

        let q = ListQuery {
            query: Some("my_var"),
            ..q
        };
        assert_eq!(list_clips(&conn, None, &q).unwrap().len(), 1);
    }

    #[test]
    fn update_title_refreshes_fts() {
        let conn = open_in_memory().unwrap();
        let result = insert_or_touch(&conn, &new_clip("x", "Old Title", "body"), false, 1).unwrap();
        update_meta(&conn, result.id, Some("New Searchable Title"), None, None).unwrap();
        let q = ListQuery {
            query: Some("searchable"),
            collection: None,
            source_app: None,
            tag: None,
            pinned_only: false,
            limit: 20,
            offset: 0,
            today_start: 0,
        };
        let rows = list_clips(&conn, None, &q).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].title_source, "user");
    }

    #[test]
    fn tags_round_trip() {
        let conn = open_in_memory().unwrap();
        let result = insert_or_touch(&conn, &new_clip("t", "Tagged", "body"), false, 1).unwrap();
        let tags = vec!["Work".to_string(), "work".to_string(), "api".to_string()];
        update_meta(&conn, result.id, None, Some(&tags), None).unwrap();
        let item = get_clip(&conn, None, result.id).unwrap().unwrap();
        assert_eq!(item.tags, vec!["api".to_string(), "work".to_string()]);
    }
}

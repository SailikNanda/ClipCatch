use crate::config::StoragePaths;
use crate::models::BackupStats;
use crate::state::AppState;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupManifest {
    format: String,
    version: u32,
    exported_at: String,
    app_version: String,
    clips: Vec<BackupClip>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupClip {
    content_hash: String,
    content_type: String,
    text_content: Option<String>,
    html_content: Option<String>,
    media_path: Option<String>,
    thumb_path: Option<String>,
    char_count: i64,
    title: String,
    title_source: String,
    category: String,
    is_secret: bool,
    secret_type: Option<String>,
    source_app: Option<String>,
    source_window: Option<String>,
    source_url: Option<String>,
    is_pinned: bool,
    copy_count: i64,
    created_at: i64,
    last_copied_at: i64,
    #[serde(default)]
    tags: Vec<String>,
}

pub fn export_backup(
    state: &AppState,
    dest_path: &str,
) -> Result<BackupStats, String> {
    let clips = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        load_backup_clips(&conn).map_err(|e| format!("Unable to read clips for backup: {e}"))?
    };

    let mut dest = std::path::PathBuf::from(dest_path.trim());
    if dest.as_os_str().is_empty() {
        return Err("Choose where to save the backup.".to_string());
    }
    if dest.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("zip")) != Some(true) {
        dest.set_extension("zip");
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Unable to create backup folder: {e}"))?;
    }

    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();

    let manifest = BackupManifest {
        format: "clipvault-backup".to_string(),
        version: 1,
        exported_at: chrono::Utc::now().to_rfc3339(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        clips: clips.clone(),
    };
    let manifest_json = serde_json::to_vec_pretty(&manifest)
        .map_err(|e| format!("Unable to serialize backup: {e}"))?;

    let file = File::create(&dest).map_err(|e| format!("Unable to create backup file: {e}"))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    zip.start_file("manifest.json", options)
        .map_err(|e| format!("Unable to write backup manifest: {e}"))?;
    zip.write_all(&manifest_json)
        .map_err(|e| format!("Unable to write backup manifest: {e}"))?;

    let mut media_names: HashSet<String> = HashSet::new();
    for clip in &clips {
        for relative in [clip.media_path.as_deref(), clip.thumb_path.as_deref()]
            .into_iter()
            .flatten()
        {
            if !media_names.insert(relative.to_string()) {
                continue;
            }
            let Some(full) = paths.resolve(relative) else {
                continue;
            };
            if !full.exists() {
                continue;
            }
            let data = match fs::read(&full) {
                Ok(data) => data,
                Err(_) => continue,
            };
            zip.start_file(relative.replace('\\', "/"), options)
                .map_err(|e| format!("Unable to add media to backup: {e}"))?;
            zip.write_all(&data)
                .map_err(|e| format!("Unable to write media to backup: {e}"))?;
        }
    }

    let file = zip
        .finish()
        .map_err(|e| format!("Unable to finish backup: {e}"))?;
    drop(file);

    let bytes = fs::metadata(&dest).map(|m| m.len()).unwrap_or(0);
    Ok(BackupStats {
        clips: clips.len() as i64,
        media_files: media_names.len() as i64,
        bytes,
        path: dest.to_string_lossy().into_owned(),
    })
}

pub fn import_backup(
    state: &AppState,
    source_path: &str,
) -> Result<BackupStats, String> {
    let path = Path::new(source_path.trim());
    if !path.exists() {
        return Err("That backup file does not exist.".to_string());
    }
    let bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let mut archive =
        ZipArchive::new(File::open(path).map_err(|e| format!("Unable to open backup: {e}"))?)
            .map_err(|_| "That file is not a valid ClipVault ZIP backup.".to_string())?;

    let manifest: BackupManifest = {
        let mut entry = archive
            .by_name("manifest.json")
            .map_err(|_| "The backup is missing its manifest.json.".to_string())?;
        let mut raw = String::new();
        entry
            .read_to_string(&mut raw)
            .map_err(|e| format!("Unable to read backup manifest: {e}"))?;
        serde_json::from_str(&raw)
            .map_err(|_| "The backup manifest is malformed.".to_string())?
    };
    if manifest.format != "clipvault-backup" {
        return Err("That ZIP is not a ClipVault backup.".to_string());
    }

    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();

    let mut media_files = 0i64;
    let mut restored_media: HashSet<String> = HashSet::new();
    for clip in &manifest.clips {
        for relative in [clip.media_path.as_deref(), clip.thumb_path.as_deref()]
            .into_iter()
            .flatten()
        {
            if !is_safe_media_path(relative) || !restored_media.insert(relative.to_string()) {
                continue;
            }
            let Some(target) = paths.resolve(relative) else {
                continue;
            };
            if target.exists() {
                media_files += 1;
                continue;
            }
            let mut entry = match archive.by_name(&relative.replace('\\', "/")) {
                Ok(entry) => entry,
                Err(_) => continue,
            };
            let mut data = Vec::new();
            if entry.read_to_end(&mut data).is_ok() && !data.is_empty() {
                if let Some(parent) = target.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if fs::write(&target, &data).is_ok() {
                    media_files += 1;
                }
            }
        }
    }

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database is busy.".to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("Unable to start the import: {e}"))?;
    let mut inserted = 0i64;

    for clip in &manifest.clips {
        if clip.content_hash.trim().is_empty() || !valid_content_type(&clip.content_type) {
            continue;
        }
        let title_source = match clip.title_source.as_str() {
            "ai" | "user" => clip.title_source.clone(),
            _ => "local".to_string(),
        };
        let category = match clip.category.as_str() {
            "code" | "link" | "command" | "note" | "contact" | "config" | "other" => {
                clip.category.clone()
            }
            _ => "note".to_string(),
        };
        let media_path = clip.media_path.clone().filter(|p| {
            is_safe_media_path(p) && paths.resolve(p).map(|f| f.exists()).unwrap_or(false)
        });
        let thumb_path = clip.thumb_path.clone().filter(|p| {
            is_safe_media_path(p) && paths.resolve(p).map(|f| f.exists()).unwrap_or(false)
        });

        let changed = tx
            .execute(
                "INSERT OR IGNORE INTO clips (
                    content_hash, content_type, text_content, html_content, media_path, thumb_path,
                    char_count, title, title_source, category, is_secret, secret_type, source_app,
                    source_window, source_url, is_pinned, copy_count, created_at, last_copied_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
                params![
                    clip.content_hash,
                    clip.content_type,
                    clip.text_content,
                    clip.html_content,
                    media_path,
                    thumb_path,
                    clip.char_count.max(0),
                    if clip.title.trim().is_empty() {
                        "Imported clip"
                    } else {
                        clip.title.trim()
                    },
                    title_source,
                    category,
                    if clip.is_secret { 1 } else { 0 },
                    clip.secret_type,
                    clip.source_app,
                    clip.source_window,
                    clip.source_url,
                    if clip.is_pinned { 1 } else { 0 },
                    clip.copy_count.max(1),
                    clip.created_at,
                    clip.last_copied_at
                ],
            )
            .map_err(|e| format!("Unable to import a clip: {e}"))?;

        if changed > 0 {
            inserted += 1;
            let id = tx.last_insert_rowid();
            insert_tags(&tx, id, &clip.tags)?;
        }
    }

    tx.commit()
        .map_err(|e| format!("Unable to finish the import: {e}"))?;

    Ok(BackupStats {
        clips: inserted,
        media_files,
        bytes,
        path: path.to_string_lossy().into_owned(),
    })
}

fn load_backup_clips(conn: &Connection) -> rusqlite::Result<Vec<BackupClip>> {
    let mut stmt = conn.prepare(
        "SELECT content_hash, content_type, text_content, html_content, media_path, thumb_path,
                char_count, title, title_source, category, is_secret, secret_type, source_app,
                source_window, source_url, is_pinned, copy_count, created_at, last_copied_at,
                COALESCE((SELECT GROUP_CONCAT(t.name, char(31)) FROM clip_tags ct JOIN tags t ON t.id = ct.tag_id WHERE ct.clip_id = clips.id), '') AS tag_list
         FROM clips ORDER BY last_copied_at DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        let tag_list: String = row.get(19)?;
        Ok(BackupClip {
            content_hash: row.get(0)?,
            content_type: row.get(1)?,
            text_content: row.get(2)?,
            html_content: row.get(3)?,
            media_path: row.get(4)?,
            thumb_path: row.get(5)?,
            char_count: row.get(6)?,
            title: row.get(7)?,
            title_source: row.get(8)?,
            category: row.get(9)?,
            is_secret: row.get::<_, i64>(10)? != 0,
            secret_type: row.get(11)?,
            source_app: row.get(12)?,
            source_window: row.get(13)?,
            source_url: row.get(14)?,
            is_pinned: row.get::<_, i64>(15)? != 0,
            copy_count: row.get(16)?,
            created_at: row.get(17)?,
            last_copied_at: row.get(18)?,
            tags: tag_list
                .split('\u{1f}')
                .filter(|t| !t.is_empty())
                .map(|t| t.to_string())
                .collect(),
        })
    })?;
    rows.collect()
}

fn insert_tags(conn: &Connection, clip_id: i64, tags: &[String]) -> Result<(), String> {
    let mut seen = HashSet::new();
    for raw in tags.iter().take(12) {
        let tag = raw.trim().to_lowercase();
        if tag.is_empty() || tag.len() > 32 || !seen.insert(tag.clone()) {
            continue;
        }
        conn.execute("INSERT OR IGNORE INTO tags (name) VALUES (?1)", params![tag])
            .map_err(|e| format!("Unable to import a tag: {e}"))?;
        let tag_id: i64 = conn
            .query_row("SELECT id FROM tags WHERE name = ?1", params![tag], |row| {
                row.get(0)
            })
            .map_err(|e| format!("Unable to resolve a tag: {e}"))?;
        conn.execute(
            "INSERT OR IGNORE INTO clip_tags (clip_id, tag_id) VALUES (?1, ?2)",
            params![clip_id, tag_id],
        )
        .map_err(|e| format!("Unable to attach a tag: {e}"))?;
    }
    Ok(())
}

fn valid_content_type(value: &str) -> bool {
    matches!(value, "text" | "html" | "image" | "files")
}

fn is_safe_media_path(relative: &str) -> bool {
    let normalized = relative.replace('\\', "/");
    normalized.starts_with("media/")
        && !normalized.contains("..")
        && !normalized.starts_with('/')
        && Path::new(&normalized)
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
}

pub fn default_backup_name() -> String {
    let stamp = chrono::Local::now().format("%Y-%m-%d_%H-%M");
    format!("ClipVault-backup-{stamp}.zip")
}

#[allow(dead_code)]
fn _assert_paths_type(_: &StoragePaths) {}

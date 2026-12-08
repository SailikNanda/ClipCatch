use crate::classifier::local_rules::{classify_text, clean_source_url, html_to_text, SourceInfo};
use crate::models::BackupStats;
use crate::state::AppState;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::read::ZipFile;
use zip::write::SimpleFileOptions;
use zip::{AesMode, CompressionMethod, ZipArchive, ZipWriter};

const BACKUP_FORMAT_VERSION: u32 = 1;
const BACKUP_FORMAT: &str = "clipcatch-backup";
const LEGACY_BACKUP_FORMAT: &str = "clipvault-backup";
const MAX_MANIFEST_BYTES: u64 = 64 * 1024 * 1024;
const MAX_BACKUP_BYTES: u64 = 4 * 1024 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES: usize = 20_000;
const MAX_MEDIA_BYTES: u64 = 128 * 1024 * 1024;
const MAX_TOTAL_MEDIA_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_CLIPS: usize = 50_000;
const MAX_CLIP_TEXT_BYTES: usize = 8 * 1024 * 1024;
const MAX_CLIP_HTML_CHARS: usize = 1_000_000;

/// Backup operations touch shared media paths and can replace the destination
/// archive. Serialize them so one failed import cannot delete media that a
/// concurrent import has already committed, and so exports cannot race imports.
static BACKUP_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// A partially written archive. The destination is only replaced after the ZIP
/// is complete, so a failed export never destroys the previous backup.
struct PendingArchive {
    path: PathBuf,
    armed: bool,
}

impl PendingArchive {
    fn beside(dest: &Path) -> Self {
        let file_name = dest
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| "clipcatch-backup.zip".to_string());
        let temp_name = format!(
            ".{file_name}.{}.{}.tmp",
            std::process::id(),
            crate::now_ms()
        );
        Self {
            path: dest.with_file_name(temp_name),
            armed: true,
        }
    }

    fn disarm(&mut self) {
        self.armed = false;
    }
}

impl Drop for PendingArchive {
    fn drop(&mut self) {
        if self.armed {
            let _ = fs::remove_file(&self.path);
        }
    }
}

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
    password: Option<&str>,
) -> Result<BackupStats, String> {
    let _backup_guard = BACKUP_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let password = password.map(str::trim).filter(|value| !value.is_empty());
    let Some(password) = password else {
        return Err("Backups must be encrypted. Set a password with at least 8 characters.".to_string());
    };
    let password_chars = password.chars().count();
    if password_chars < 8 {
        return Err("Use a backup password with at least 8 characters.".to_string());
    }
    if password_chars > 128 {
        return Err("Use a backup password no longer than 128 characters.".to_string());
    }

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
    if let Some(parent) = dest.parent().filter(|parent| !parent.as_os_str().is_empty()) {
        fs::create_dir_all(parent).map_err(|e| format!("Unable to create backup folder: {e}"))?;
    }

    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();

    let manifest = BackupManifest {
        format: BACKUP_FORMAT.to_string(),
        version: BACKUP_FORMAT_VERSION,
        exported_at: rfc3339_now(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        clips: clips.clone(),
    };
    let manifest_json = serde_json::to_vec_pretty(&manifest)
        .map_err(|e| format!("Unable to serialize backup: {e}"))?;

    // import_backup enforces these limits. Checking them here means an export
    // either produces a restorable file or fails while the user is present,
    // rather than reporting success and failing months later during a restore.
    if clips.len() > MAX_CLIPS {
        return Err("This library has more clips than a ClipCatch backup can restore.".to_string());
    }
    if manifest_json.len() as u64 > MAX_MANIFEST_BYTES {
        return Err(
            "This library is too large for a single ClipCatch backup. Clear old clips and try again."
                .to_string(),
        );
    }
    for clip in &clips {
        if clip
            .text_content
            .as_deref()
            .map(|value| value.len() > MAX_CLIP_TEXT_BYTES)
            .unwrap_or(false)
            || clip
                .html_content
                .as_deref()
                .map(|value| value.chars().count() > MAX_CLIP_HTML_CHARS)
                .unwrap_or(false)
        {
            return Err(
                "A clip in this library is too large for a ClipCatch backup to restore."
                    .to_string(),
            );
        }
    }

    let mut temp = PendingArchive::beside(&dest);
    let file = File::create(&temp.path).map_err(|e| format!("Unable to create backup file: {e}"))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .with_aes_encryption(AesMode::Aes256, password);

    zip.start_file("manifest.json", options)
        .map_err(|e| format!("Unable to write backup manifest: {e}"))?;
    zip.write_all(&manifest_json)
        .map_err(|e| format!("Unable to write backup manifest: {e}"))?;

    let mut seen_media: HashSet<String> = HashSet::new();
    let mut exported_media = 0i64;
    let mut total_media_bytes = 0u64;
    for clip in &clips {
        for relative in [clip.media_path.as_deref(), clip.thumb_path.as_deref()]
            .into_iter()
            .flatten()
        {
            if !seen_media.insert(relative.to_string()) {
                continue;
            }
            let Some(full) = paths.resolve(relative) else {
                continue;
            };
            if !full.exists() {
                continue;
            }
            let size = fs::metadata(&full).map(|m| m.len()).unwrap_or(0);
            if size > MAX_MEDIA_BYTES {
                return Err(format!(
                    "A media file in this library ({relative}) is too large for a ClipCatch backup."
                ));
            }
            if exported_media + 1 >= MAX_ARCHIVE_ENTRIES as i64 {
                return Err(
                    "This library has more media files than a ClipCatch backup can restore."
                        .to_string(),
                );
            }
            total_media_bytes = total_media_bytes.saturating_add(size);
            if total_media_bytes > MAX_TOTAL_MEDIA_BYTES {
                return Err(
                    "This library has more media than a single ClipCatch backup can restore."
                        .to_string(),
                );
            }
            let data = match fs::read(&full) {
                Ok(data) => data,
                Err(_) => continue,
            };
            zip.start_file(relative.replace('\\', "/"), options)
                .map_err(|e| format!("Unable to add media to backup: {e}"))?;
            zip.write_all(&data)
                .map_err(|e| format!("Unable to write media to backup: {e}"))?;
            exported_media += 1;
        }
    }

    let file = zip
        .finish()
        .map_err(|e| format!("Unable to finish backup: {e}"))?;
    drop(file);

    // Only replace the chosen destination once the archive is complete.
    fs::rename(&temp.path, &dest).map_err(|e| format!("Unable to save the backup: {e}"))?;
    temp.disarm();

    let bytes = fs::metadata(&dest).map(|m| m.len()).unwrap_or(0);
    Ok(BackupStats {
        clips: clips.len() as i64,
        media_files: exported_media,
        bytes,
        path: dest.to_string_lossy().into_owned(),
    })
}

pub fn import_backup(
    state: &AppState,
    source_path: &str,
    password: Option<&str>,
) -> Result<BackupStats, String> {
    let _backup_guard = BACKUP_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let password = password.map(str::trim).filter(|value| !value.is_empty());
    let path = Path::new(source_path.trim());
    if !path.exists() {
        return Err("That backup file does not exist.".to_string());
    }
    let bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    if bytes > MAX_BACKUP_BYTES {
        return Err("This backup file is larger than ClipCatch can import.".to_string());
    }
    let mut archive =
        ZipArchive::new(File::open(path).map_err(|e| format!("Unable to open backup: {e}"))?)
            .map_err(|_| "That file is not a valid ClipCatch ZIP backup.".to_string())?;
    if archive.len() > MAX_ARCHIVE_ENTRIES {
        return Err("This backup contains too many archive entries.".to_string());
    }

    let manifest_bytes = read_entry(
        &mut archive,
        "manifest.json",
        password,
        MAX_MANIFEST_BYTES,
        "The backup manifest",
    )?;
    let manifest: BackupManifest = serde_json::from_slice(&manifest_bytes)
        .map_err(|_| "The backup manifest is malformed.".to_string())?;
    if !is_backup_format(&manifest.format) {
        return Err("That ZIP is not a ClipCatch backup.".to_string());
    }
    if manifest.version == 0 || manifest.version > BACKUP_FORMAT_VERSION {
        return Err("This backup was created by a newer ClipCatch version.".to_string());
    }
    if manifest.clips.len() > MAX_CLIPS {
        return Err("This backup contains more clips than ClipCatch can import.".to_string());
    }

    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();

    // Validate clip rows before writing any media, so an edited manifest cannot
    // leave files on disk for clips the import will skip. Duplicate hashes
    // inside one manifest are dropped so a clip cannot write two media sets.
    let mut seen_hashes: HashSet<String> = HashSet::new();
    let valid_clips: Vec<&BackupClip> = manifest
        .clips
        .iter()
        .filter(|clip| valid_import_clip(clip))
        .filter(|clip| seen_hashes.insert(clip.content_hash.trim().to_lowercase()))
        .collect();

    // Clips already in the library are not inserted again, but a backup should
    // still restore media files that the existing row references and that have
    // gone missing from disk. Only paths owned by the row are restored; paths
    // from the manifest are ignored for these clips so an edited backup cannot
    // overwrite media belonging to another clip.
    let mut insert_clips: Vec<&BackupClip> = Vec::new();
    let mut existing_media: HashSet<String> = HashSet::new();
    {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        for clip in &valid_clips {
            let row = conn.query_row(
                "SELECT media_path, thumb_path FROM clips WHERE content_hash = ?1 LIMIT 1",
                params![clip.content_hash.trim()],
                |row| {
                    Ok((
                        row.get::<_, Option<String>>(0)?,
                        row.get::<_, Option<String>>(1)?,
                    ))
                },
            );
            match row {
                Ok((media, thumb)) => {
                    for relative in [media, thumb].into_iter().flatten() {
                        if is_safe_media_path(&relative) {
                            existing_media.insert(relative);
                        }
                    }
                }
                Err(rusqlite::Error::QueryReturnedNoRows) => insert_clips.push(clip),
                Err(error) => return Err(format!("Unable to check the library: {error}")),
            }
        }
    }

    let mut media_paths: Vec<String> = Vec::new();
    for clip in &insert_clips {
        for relative in [clip.media_path.as_deref(), clip.thumb_path.as_deref()]
            .into_iter()
            .flatten()
        {
            if is_safe_media_path(relative) {
                media_paths.push(relative.to_string());
            }
        }
    }
    media_paths.extend(existing_media);

    let mut cleanup = MediaCleanup::default();
    let mut media_files = 0i64;
    let mut total_media_bytes = 0u64;
    let mut restored_media: HashSet<String> = HashSet::new();
    for relative in &media_paths {
        if !restored_media.insert(relative.to_string()) {
            continue;
        }
        let Some(target) = paths.resolve(relative) else {
            continue;
        };
        if target.exists() {
            media_files += 1;
            continue;
        }
        let archive_name = relative.replace('\\', "/");
        let data = match read_entry(
            &mut archive,
            &archive_name,
            password,
            MAX_MEDIA_BYTES,
            "A media file",
        ) {
            Ok(data) => data,
            Err(error) if error.contains("missing") => continue,
            Err(error) => return Err(error),
        };
        if data.is_empty() {
            continue;
        }
        total_media_bytes = total_media_bytes.saturating_add(data.len() as u64);
        if total_media_bytes > MAX_TOTAL_MEDIA_BYTES {
            return Err("This backup expands to more media than ClipCatch can import.".to_string());
        }
        if let Some(parent) = target.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let mut file = match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&target)
        {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                media_files += 1;
                continue;
            }
            Err(error) => return Err(format!("Unable to restore a media file: {error}")),
        };
        // Register the file before writing so a partial write is removed if the
        // import fails. The archive lock keeps concurrent imports out.
        cleanup.track(target);
        file.write_all(&data)
            .map_err(|e| format!("Unable to restore a media file: {e}"))?;
        media_files += 1;
    }

    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database is busy.".to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("Unable to start the import: {e}"))?;
    let mut inserted = 0i64;

    for clip in insert_clips {
        // Never trust the manifest's is_secret flag. A backup can be edited
        // before import; re-scan so an unmarked credential cannot reach Gemini.
        let (is_secret, secret_type) = imported_secret(clip);
        let text_content = clip.text_content.clone();
        let char_count = text_content
            .as_deref()
            .map(|value| value.chars().count() as i64)
            .unwrap_or(clip.char_count.max(0));
        let title = {
            let trimmed = clip.title.trim();
            if trimmed.is_empty() {
                "Imported clip".to_string()
            } else {
                trimmed.chars().take(160).collect()
            }
        };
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
        let now = crate::now_ms();
        let created_at = clip.created_at.clamp(0, now + 86_400_000);
        let last_copied_at = clip.last_copied_at.clamp(0, now + 86_400_000);

        let changed = tx
            .execute(
                "INSERT OR IGNORE INTO clips (
                    content_hash, content_type, text_content, html_content, media_path, thumb_path,
                    char_count, title, title_source, category, is_secret, secret_type, source_app,
                    source_window, source_url, is_pinned, copy_count, created_at, last_copied_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
                params![
                    clip.content_hash.trim(),
                    clip.content_type,
                    text_content,
                    clip.html_content,
                    media_path,
                    thumb_path,
                    char_count,
                    title,
                    title_source,
                    category,
                    if is_secret { 1 } else { 0 },
                    bounded(secret_type, 64),
                    bounded(clip.source_app.clone(), 260),
                    bounded(clip.source_window.clone(), 512),
                    safe_import_url(clip.source_url.clone()),
                    if clip.is_pinned { 1 } else { 0 },
                    clip.copy_count.clamp(1, 1_000_000),
                    created_at,
                    last_copied_at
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
    cleanup.disarm();

    Ok(BackupStats {
        clips: inserted,
        media_files,
        bytes,
        path: path.to_string_lossy().into_owned(),
    })
}

fn valid_import_clip(clip: &BackupClip) -> bool {
    !clip.content_hash.trim().is_empty()
        && clip.content_hash.len() <= 128
        && clip.content_hash.chars().all(|c| c.is_ascii_hexdigit())
        && valid_content_type(&clip.content_type)
        && !clip
            .text_content
            .as_deref()
            .map(|value| value.len() > MAX_CLIP_TEXT_BYTES)
            .unwrap_or(false)
        && !clip
            .html_content
            .as_deref()
            .map(|value| value.chars().count() > MAX_CLIP_HTML_CHARS)
            .unwrap_or(false)
}

/// Removes media written during a failed import. The database transaction is
/// committed last, so a rollback must not leave files behind.
#[derive(Default)]
struct MediaCleanup {
    paths: Vec<PathBuf>,
    armed: bool,
}

impl MediaCleanup {
    fn track(&mut self, path: PathBuf) {
        self.paths.push(path);
        self.armed = true;
    }

    fn disarm(&mut self) {
        self.armed = false;
        self.paths.clear();
    }
}

impl Drop for MediaCleanup {
    fn drop(&mut self) {
        if !self.armed {
            return;
        }
        for path in &self.paths {
            let _ = fs::remove_file(path);
        }
    }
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

fn open_entry<'a>(
    archive: &'a mut ZipArchive<File>,
    name: &str,
    password: Option<&str>,
) -> Result<ZipFile<'a, File>, String> {
    let result = match password {
        Some(value) => archive.by_name_decrypt(name, value.as_bytes()),
        None => archive.by_name(name),
    };
    result.map_err(|error| match error {
        zip::result::ZipError::UnsupportedArchive(zip::result::ZipError::PASSWORD_REQUIRED) => {
            "This backup is encrypted. Enter its password and try again.".to_string()
        }
        zip::result::ZipError::InvalidPassword => {
            "Could not decrypt the backup. Check the password and try again.".to_string()
        }
        zip::result::ZipError::FileNotFound => format!("The backup is missing {name}."),
        _ => format!("Unable to read {name} from the backup."),
    })
}

fn read_entry(
    archive: &mut ZipArchive<File>,
    name: &str,
    password: Option<&str>,
    limit: u64,
    label: &str,
) -> Result<Vec<u8>, String> {
    let mut entry = open_entry(archive, name, password)?;
    if entry.size() > limit {
        return Err(format!("{label} is larger than ClipCatch allows."));
    }
    let mut data = Vec::new();
    entry
        .by_ref()
        .take(limit + 1)
        .read_to_end(&mut data)
        .map_err(|error| {
            if password.is_some() {
                "Could not decrypt the backup. Check the password and try again.".to_string()
            } else {
                format!("Unable to read {name}: {error}")
            }
        })?;
    if data.len() as u64 > limit {
        return Err(format!("{label} is larger than ClipCatch allows."));
    }
    Ok(data)
}

fn imported_secret(clip: &BackupClip) -> (bool, Option<String>) {
    if clip.is_secret {
        return (true, clip.secret_type.clone());
    }
    if !matches!(clip.content_type.as_str(), "text" | "html") {
        return (false, None);
    }
    let sample: String = clip
        .text_content
        .as_deref()
        .filter(|value| !value.trim().is_empty())
        .map(|value| value.chars().take(200_000).collect())
        .or_else(|| {
            clip.html_content
                .as_deref()
                .map(|value| html_to_text(&value.chars().take(200_000).collect::<String>()))
        })
        .unwrap_or_default();
    if sample.trim().is_empty() {
        return (false, None);
    }
    let found = classify_text(
        &sample,
        SourceInfo {
            app: clip.source_app.as_deref(),
            window: clip.source_window.as_deref(),
            url: clip.source_url.as_deref(),
        },
    );
    if found.is_secret {
        (true, found.secret_type)
    } else {
        (false, None)
    }
}

fn bounded(value: Option<String>, max_chars: usize) -> Option<String> {
    value
        .map(|value| value.trim().chars().take(max_chars).collect::<String>())
        .filter(|value| !value.is_empty())
}

fn safe_import_url(value: Option<String>) -> Option<String> {
    let value = value?;
    let trimmed = value.trim();
    if trimmed.len() > 2048 {
        return None;
    }
    clean_source_url(trimmed)
}

fn valid_content_type(value: &str) -> bool {
    matches!(value, "text" | "html" | "image" | "files")
}

fn is_backup_format(value: &str) -> bool {
    value == BACKUP_FORMAT || value == LEGACY_BACKUP_FORMAT
}

fn is_safe_media_path(relative: &str) -> bool {
    let normalized = relative.replace('\\', "/");
    normalized.starts_with("media/")
        && normalized.len() <= 512
        && !normalized.contains("..")
        && !normalized.contains("//")
        && normalized
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '.' | '_' | '-'))
        && Path::new(&normalized)
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
}

fn rfc3339_now() -> String {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backup_formats_accept_legacy_name() {
        assert!(is_backup_format("clipcatch-backup"));
        assert!(is_backup_format("clipvault-backup"));
        assert!(!is_backup_format("other-backup"));
    }

    #[test]
    fn media_paths_reject_traversal_and_alternate_streams() {
        assert!(is_safe_media_path("media/images/abc123.png"));
        assert!(is_safe_media_path("media\\thumbs\\abc123.png"));
        assert!(!is_safe_media_path("media/../secret.png"));
        assert!(!is_safe_media_path("media/images/abc.png:evil"));
        assert!(!is_safe_media_path("C:/Windows/system32/evil.png"));
        assert!(!is_safe_media_path("media/images/a b.png"));
    }

    #[test]
    fn encrypted_backup_round_trip_and_password_required() {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!("clipcatch-backup-test-{stamp}.zip"));
        let password = "correct horse battery staple";
        let payload = br#"{"format":"clipcatch-backup","version":1,"clips":[]}"#;

        {
            let file = File::create(&path).unwrap();
            let mut zip = ZipWriter::new(file);
            let options = SimpleFileOptions::default()
                .compression_method(CompressionMethod::Deflated)
                .with_aes_encryption(AesMode::Aes256, password);
            zip.start_file("manifest.json", options).unwrap();
            zip.write_all(payload).unwrap();
            zip.finish().unwrap();
        }

        {
            let mut archive = ZipArchive::new(File::open(&path).unwrap()).unwrap();
            let read = read_entry(
                &mut archive,
                "manifest.json",
                Some(password),
                MAX_MANIFEST_BYTES,
                "The backup manifest",
            )
            .unwrap();
            assert_eq!(read, payload.to_vec());
        }

        {
            let mut archive = ZipArchive::new(File::open(&path).unwrap()).unwrap();
            let error = read_entry(
                &mut archive,
                "manifest.json",
                None,
                MAX_MANIFEST_BYTES,
                "The backup manifest",
            )
            .unwrap_err();
            assert!(error.contains("encrypted"));
        }

        let _ = fs::remove_file(&path);
    }
}

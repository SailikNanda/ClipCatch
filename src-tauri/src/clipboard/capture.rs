#![cfg(windows)]

use crate::ai;
use crate::classifier::{
    classify_files, classify_image, classify_text, html_to_text, SourceInfo,
};
use crate::clipboard::exclusions;
use crate::clipboard::extractor::{self, ClipboardImage, RawCapture};
use crate::context::win32_window;
use crate::db::queries;
use crate::media;
use crate::models::NewClip;
use crate::state::AppState;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager};

struct Prepared {
    new_clip: NewClip,
    hash: String,
    image: Option<ClipboardImage>,
    is_secret: bool,
    notify_ai: bool,
}

pub fn handle_update(app: &AppHandle) {
    let state = app.state::<AppState>();
    if state.paused() {
        return;
    }

    let (respect_password_managers, excluded_apps, secret_policy) = match state.config.lock() {
        Ok(config) => (
            config.respect_password_managers,
            config.excluded_apps.clone(),
            config.secret_cloud_policy.clone(),
        ),
        Err(_) => return,
    };

    // Capture the foreground app before touching the clipboard.
    let source = win32_window::capture_source();
    if respect_password_managers
        && exclusions::is_process_excluded(source.app.as_deref(), &excluded_apps)
    {
        return;
    }

    let raw = match extractor::read_clipboard(respect_password_managers) {
        Ok(Some(raw)) => raw,
        Ok(None) => return,
        Err(err) => {
            eprintln!("[ClipCatch] Clipboard read skipped: {err}");
            return;
        }
    };

    // The foreground app above is a fast-path check. Re-check with the
    // clipboard owner for the snapshot we actually read so switching apps
    // during the listener's settle delay cannot bypass an exclusion. If
    // Windows reports no owner, the foreground snapshot is the best available
    // fallback.
    if respect_password_managers
        && exclusions::is_process_excluded(
            raw.owner_app.as_deref().or(source.app.as_deref()),
            &excluded_apps,
        )
    {
        return;
    }

    let Some(mut prepared) = prepare(
        raw,
        source.app.as_deref(),
        source.window.as_deref(),
        &secret_policy,
    ) else {
        return;
    };

    let now = crate::now_ms();
    if state.consume_self_write(&prepared.hash) {
        return;
    }

    let paths = match state.paths.lock() {
        Ok(paths) => paths.clone(),
        Err(_) => return,
    };

    if let Some(image) = &prepared.image {
        match media::save_image(
            &paths,
            &prepared.hash,
            &image.rgba,
            image.width,
            image.height,
        ) {
            Ok((media_path, thumb_path)) => {
                prepared.new_clip.media_path = Some(media_path);
                prepared.new_clip.thumb_path = Some(thumb_path);
            }
            Err(err) => {
                eprintln!("[ClipCatch] Image could not be saved: {err}");
                return;
            }
        }
    }

    let upsert = {
        let conn = match state.db.lock() {
            Ok(conn) => conn,
            Err(_) => return,
        };
        match queries::insert_or_touch(&conn, &prepared.new_clip, false, now) {
            Ok(result) => result,
            Err(err) => {
                eprintln!("[ClipCatch] Could not persist clipboard item: {err}");
                return;
            }
        }
    };

    if !upsert.inserted {
        let _ = app.emit("clip-touched", serde_json::json!({ "id": upsert.id }));
        return;
    }

    let item = {
        let conn = match state.db.lock() {
            Ok(conn) => conn,
            Err(_) => return,
        };
        queries::get_clip(&conn, Some(&paths), upsert.id).ok().flatten()
    };

    if let Some(item) = item {
        let _ = app.emit("clip-added", &item);
    }

    if prepared.notify_ai {
        ai::queue_clip(state.inner(), upsert.id, prepared.is_secret);
    }
}

fn prepare(
    raw: RawCapture,
    app: Option<&str>,
    window: Option<&str>,
    secret_policy: &str,
) -> Option<Prepared> {
    let RawCapture {
        text,
        html,
        files,
        source_url,
        image,
        owner_app: _,
        from_html,
    } = raw;
    let source = SourceInfo {
        app,
        window,
        url: source_url.as_deref(),
    };
    let source_app = app.map(|value| value.to_string());
    let source_window = window.map(|value| value.to_string());

    if let Some(files) = files.filter(|files| !files.is_empty()) {
        let hash = hash_files(&files);
        let classification = classify_files(&files, source);
        let json = serde_json::to_string(&files).ok()?;
        return Some(Prepared {
            hash: hash.clone(),
            image: None,
            is_secret: false,
            notify_ai: false,
            new_clip: NewClip {
                content_hash: hash.clone(),
                content_type: "files".to_string(),
                text_content: Some(json.clone()),
                html_content: None,
                media_path: None,
                thumb_path: None,
                char_count: json.chars().count() as i64,
                title: classification.title,
                title_source: "local".to_string(),
                category: classification.category,
                is_secret: false,
                secret_type: None,
                source_app,
                source_window,
                source_url,
            },
        });
    }

    if let Some(image) = image {
        let hash = hash_image(&image);
        let classification = classify_image(image.width, image.height, source);
        return Some(Prepared {
            hash: hash.clone(),
            image: Some(image),
            is_secret: false,
            notify_ai: false,
            new_clip: NewClip {
                content_hash: hash.clone(),
                content_type: "image".to_string(),
                text_content: None,
                html_content: None,
                media_path: None,
                thumb_path: None,
                char_count: 0,
                title: classification.title,
                title_source: "local".to_string(),
                category: classification.category,
                is_secret: false,
                secret_type: None,
                source_app,
                source_window,
                source_url,
            },
        });
    }

    let text = text
        .or_else(|| html.as_deref().map(html_to_text))
        .unwrap_or_default();
    let normalized = normalize_text(&text);
    if normalized.trim().is_empty() {
        return None;
    }

    let hash = hash_text(&normalized);
    let classification = classify_text(&normalized, source);
    let is_secret = classification.is_secret;
    let notify_ai = !is_secret || secret_policy == "metadata_only";
    let content_type = if from_html || (html.is_some() && text.trim().is_empty()) {
        "html"
    } else {
        "text"
    };

    Some(Prepared {
        hash: hash.clone(),
        image: None,
        is_secret,
        notify_ai,
        new_clip: NewClip {
            content_hash: hash.clone(),
            content_type: content_type.to_string(),
            text_content: Some(normalized.clone()),
            html_content: html.map(|value| value.chars().take(1_000_000).collect()),
            media_path: None,
            thumb_path: None,
            char_count: normalized.chars().count() as i64,
            title: classification.title,
            title_source: "local".to_string(),
            category: classification.category,
            is_secret,
            secret_type: classification.secret_type,
            source_app,
            source_window,
            source_url,
        },
    })
}

fn normalize_text(text: &str) -> String {
    text.replace('\0', "")
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .trim_end()
        .to_string()
}

pub fn hash_text(text: &str) -> String {
    let mut hasher = Sha256::new();
    // Stable hash namespaces: changing these would create duplicates for clips
    // captured before the ClipCatch rename, so they keep the original prefix.
    hasher.update(b"clipvault-text-v1");
    hasher.update(text.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn hash_files(files: &[String]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"clipvault-files-v1");
    if let Ok(json) = serde_json::to_vec(files) {
        hasher.update(json);
    }
    hex::encode(hasher.finalize())
}

fn hash_image(image: &ClipboardImage) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"clipvault-image-v1");
    hasher.update(image.width.to_le_bytes());
    hasher.update(image.height.to_le_bytes());
    hasher.update(&image.rgba);
    hex::encode(hasher.finalize())
}

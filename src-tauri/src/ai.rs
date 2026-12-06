use crate::classifier::gemini_client;
use crate::classifier::local_rules::{classify_text, html_to_text, SourceInfo};
use crate::db::queries;
use crate::models::ClipItem;
use crate::state::AppState;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::mpsc::UnboundedReceiver;

pub fn spawn_worker(app: AppHandle, mut rx: UnboundedReceiver<i64>) {
    tauri::async_runtime::spawn(async move {
        while let Some(clip_id) = rx.recv().await {
            match enrich_clip(&app, clip_id, false).await {
                Ok(_) => {}
                Err(err) => eprintln!("[ClipCatch] AI titling skipped for clip {clip_id}: {err}"),
            }
            tokio::time::sleep(std::time::Duration::from_millis(120)).await;
        }
    });
}

pub async fn enrich_clip(
    app: &AppHandle,
    clip_id: i64,
    manual: bool,
) -> Result<ClipItem, String> {
    let state = app.state::<AppState>();

    let (auto_enabled, model, fallback_model, policy) = {
        let config = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        (
            config.ai_enabled,
            config.ai_model.clone(),
            config.ai_fallback_model.clone(),
            config.secret_cloud_policy.clone(),
        )
    };

    if !manual && !auto_enabled {
        return Err("Automatic AI titling is turned off.".to_string());
    }

    let api_key = state
        .ai_key
        .read()
        .map_err(|_| "API key state is locked.".to_string())?
        .clone()
        .filter(|key| !key.trim().is_empty())
        .ok_or_else(|| "Add a Gemini API key in Settings first.".to_string())?;

    let source = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        queries::get_ai_source(&conn, clip_id)
            .map_err(|e| format!("Unable to load clip: {e}"))?
    }
    .ok_or_else(|| "That clip no longer exists.".to_string())?;

    let raw_content = match source.text_content.as_ref() {
        Some(text) if !text.trim().is_empty() => text.clone(),
        _ => source
            .html_content
            .as_deref()
            .map(html_to_text)
            .unwrap_or_default(),
    };

    if raw_content.trim().is_empty() {
        return Err("This clip has no text content to title.".to_string());
    }

    // Re-scan immediately before the network call. This catches clips stored
    // before a Firewall rule existed and anything a backup or import marked
    // as non-secret incorrectly.
    let detected = if source.is_secret {
        None
    } else {
        Some(classify_text(
            &raw_content,
            SourceInfo {
                app: source.source_app.as_deref(),
                window: source.source_window.as_deref(),
                url: source.source_url.as_deref(),
            },
        ))
    };
    let detected_secret = detected.as_ref().filter(|result| result.is_secret);
    let is_secret = source.is_secret || detected_secret.is_some();

    if is_secret && policy != "metadata_only" {
        if let Some(secret_type) = detected_secret.and_then(|result| result.secret_type.as_deref()) {
            let conn = state
                .db
                .lock()
                .map_err(|_| "Database is busy.".to_string())?;
            let _ = queries::mark_secret(&conn, clip_id, secret_type);
        }
        return Err(
            "Secret Firewall: this clip contains a credential and will not be sent to Gemini."
                .to_string(),
        );
    }

    let content = if is_secret {
        let kind = source
            .secret_type
            .as_deref()
            .or_else(|| detected_secret.and_then(|result| result.secret_type.as_deref()))
            .unwrap_or("secret")
            .to_uppercase();
        format!("[REDACTED_{kind}]")
    } else {
        raw_content
    };

    let generated =
        gemini_client::generate_title(&api_key, &model, &fallback_model, &source, &content).await?;

    {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        queries::apply_ai_title(
            &conn,
            clip_id,
            &generated.title,
            &generated.category,
            &generated.tags,
        )
        .map_err(|e| format!("Unable to save the AI title: {e}"))?;
    }

    let item = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        let paths = state
            .paths
            .lock()
            .map_err(|_| "Storage is busy.".to_string())?;
        queries::get_clip(&conn, Some(&paths), clip_id)
            .map_err(|e| format!("Unable to refresh clip: {e}"))?
            .ok_or_else(|| "That clip no longer exists.".to_string())?
    };

    let _ = app.emit("clip-updated", &item);
    Ok(item)
}

pub fn queue_clip(state: &AppState, clip_id: i64, is_secret: bool) {
    let (enabled, policy) = match state.config.lock() {
        Ok(config) => (config.ai_enabled, config.secret_cloud_policy.clone()),
        Err(_) => return,
    };
    if !enabled {
        return;
    }
    if is_secret && policy != "metadata_only" {
        return;
    }
    let has_key = state
        .ai_key
        .read()
        .map(|key| key.as_ref().map(|k| !k.trim().is_empty()).unwrap_or(false))
        .unwrap_or(false);
    if !has_key {
        return;
    }
    let _ = state.ai_tx.send(clip_id);
}

pub fn queue_recent_local(app: &AppHandle, limit: i64) {
    let state = app.state::<AppState>();
    let ids = {
        let Ok(conn) = state.db.lock() else {
            return;
        };
        queries::recent_local_clip_ids(&conn, limit).unwrap_or_default()
    };
    for id in ids {
        let _ = state.ai_tx.send(id);
    }
}

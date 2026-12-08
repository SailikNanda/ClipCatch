use crate::ai;
use crate::backup;
use crate::classifier::gemini_client;
use crate::clipboard::{focus, paste};
use crate::config::{self, AppConfig, DEFAULT_AI_MODEL, FALLBACK_AI_MODEL};
use crate::db::{queries, schema};
use crate::media;
use crate::models::{
    AiModelInfo, AppSettings, BackupStats, ClipDetail, ClipItem, Facets, SettingsPatch,
};
use crate::state::AppState;
use crate::tray;
use std::path::Path;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State};

fn today_start() -> i64 {
    let now = time::OffsetDateTime::now_local()
        .unwrap_or_else(|_| time::OffsetDateTime::now_utc());
    let midnight = now.replace_time(time::Time::MIDNIGHT);
    (midnight.unix_timestamp_nanos() / 1_000_000) as i64
}

pub fn settings_snapshot(state: &AppState) -> Result<AppSettings, String> {
    let cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is locked.".to_string())?
        .clone();
    let has_ai_key = state
        .ai_key
        .read()
        .map(|key| key.as_ref().map(|k| !k.trim().is_empty()).unwrap_or(false))
        .unwrap_or(false);

    Ok(AppSettings {
        storage_root: paths.root_string(),
        onboarding_complete: cfg.onboarding_complete,
        autostart: cfg.autostart,
        start_minimized: cfg.start_minimized,
        overlay_shortcut: cfg.overlay_shortcut,
        ai_enabled: cfg.ai_enabled,
        ai_provider: cfg.ai_provider,
        ai_model: cfg.ai_model,
        ai_fallback_model: cfg.ai_fallback_model,
        secret_cloud_policy: cfg.secret_cloud_policy,
        respect_password_managers: cfg.respect_password_managers,
        excluded_apps: cfg.excluded_apps,
        retention_days: cfg.retention_days,
        theme: cfg.theme,
        capture_paused: state.paused(),
        has_ai_key,
        ai_models: cfg.ai_models,
        version: env!("CARGO_PKG_VERSION").to_string(),
        db_path: paths.db.to_string_lossy().into_owned(),
        config_path: config::config_path().to_string_lossy().into_owned(),
    })
}

fn apply_autostart(app: &AppHandle, enabled: bool) {
    #[cfg(not(debug_assertions))]
    {
        use tauri_plugin_autostart::ManagerExt;
        let manager = app.autolaunch();
        let _ = if enabled {
            manager.enable()
        } else {
            manager.disable()
        };
    }
    #[cfg(debug_assertions)]
    {
        // Do not register the debug binary as a Windows startup entry.
        let _ = (app, enabled);
    }
}

fn apply_models(cfg: &mut AppConfig, models: Vec<AiModelInfo>) {
    if models.is_empty() {
        return;
    }
    let ids: Vec<&str> = models.iter().map(|m| m.id.as_str()).collect();
    let contains = |id: &str| ids.iter().any(|candidate| candidate.eq_ignore_ascii_case(id));

    if !contains(&cfg.ai_model) {
        cfg.ai_model = if contains(DEFAULT_AI_MODEL) {
            DEFAULT_AI_MODEL.to_string()
        } else if contains(FALLBACK_AI_MODEL) {
            FALLBACK_AI_MODEL.to_string()
        } else {
            models[0].id.clone()
        };
    }
    if cfg.ai_fallback_model.eq_ignore_ascii_case(&cfg.ai_model)
        || !contains(&cfg.ai_fallback_model)
    {
        cfg.ai_fallback_model = if contains(FALLBACK_AI_MODEL)
            && !FALLBACK_AI_MODEL.eq_ignore_ascii_case(&cfg.ai_model)
        {
            FALLBACK_AI_MODEL.to_string()
        } else if contains(DEFAULT_AI_MODEL) && !DEFAULT_AI_MODEL.eq_ignore_ascii_case(&cfg.ai_model)
        {
            DEFAULT_AI_MODEL.to_string()
        } else {
            models
                .iter()
                .find(|m| !m.id.eq_ignore_ascii_case(&cfg.ai_model))
                .map(|m| m.id.clone())
                .unwrap_or_else(|| cfg.ai_model.clone())
        };
    }
    cfg.ai_models = models;
}

#[tauri::command]
pub fn list_clips(
    state: State<'_, AppState>,
    query: Option<String>,
    collection: Option<String>,
    source_app: Option<String>,
    tag: Option<String>,
    pinned_only: Option<bool>,
    limit: Option<i64>,
    offset: Option<i64>,
) -> Result<Vec<ClipItem>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database is busy.".to_string())?;
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    let request = queries::ListQuery {
        query: query.as_deref(),
        collection: collection.as_deref(),
        source_app: source_app.as_deref(),
        tag: tag.as_deref(),
        pinned_only: pinned_only.unwrap_or(false),
        limit: limit.unwrap_or(120),
        offset: offset.unwrap_or(0),
        today_start: today_start(),
    };
    queries::list_clips(&conn, Some(&paths), &request)
        .map_err(|e| format!("Could not load clips: {e}"))
}

#[tauri::command]
pub fn get_clip(state: State<'_, AppState>, id: i64) -> Result<ClipDetail, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database is busy.".to_string())?;
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    queries::get_detail(&conn, &paths, id)
        .map_err(|e| format!("Could not load the clip: {e}"))?
        .ok_or_else(|| "That clip no longer exists.".to_string())
}

#[tauri::command]
pub fn get_facets(state: State<'_, AppState>) -> Result<Facets, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database is busy.".to_string())?;
    queries::get_facets(&conn, today_start()).map_err(|e| format!("Could not load counts: {e}"))
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    settings_snapshot(state.inner())
}

fn apply_storage_root(state: &AppState, root: &str) -> Result<(), String> {
    let old_paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    if Path::new(root) == old_paths.root {
        return Ok(());
    }
    {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        schema::checkpoint(&conn).map_err(|e| format!("Could not flush the database: {e}"))?;
    }
    let new_paths = config::migrate_storage(&old_paths, root, || Ok(()))?;
    let new_conn = schema::open(&new_paths.db)
        .map_err(|e| format!("Could not open the new database: {e}"))?;
    {
        let mut conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        *conn = new_conn;
    }
    {
        let mut paths = state
            .paths
            .lock()
            .map_err(|_| "Storage is busy.".to_string())?;
        *paths = new_paths;
    }
    Ok(())
}

#[tauri::command]
pub fn complete_onboarding(
    app: AppHandle,
    state: State<'_, AppState>,
    storage_root: Option<String>,
) -> Result<AppSettings, String> {
    let root = storage_root
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(config::default_storage_root);

    apply_storage_root(state.inner(), &root)?;

    let mut cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    cfg.storage_root = root;
    cfg.onboarding_complete = true;
    config::save_config(&cfg)?;
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        *guard = cfg;
    }

    crate::start_clipboard_listener(&app);

    let snapshot = settings_snapshot(state.inner())?;
    let _ = app.emit("settings-updated", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: SettingsPatch,
) -> Result<AppSettings, String> {
    let mut cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    let previous_shortcut = cfg.overlay_shortcut.clone();
    let previous_ai_enabled = cfg.ai_enabled;
    let previous_retention = cfg.retention_days;
    let previous_autostart = cfg.autostart;

    let SettingsPatch {
        storage_root,
        autostart,
        start_minimized,
        overlay_shortcut,
        ai_enabled,
        ai_model,
        ai_fallback_model,
        secret_cloud_policy,
        respect_password_managers,
        excluded_apps,
        retention_days,
        theme,
    } = patch;

    let next_shortcut = overlay_shortcut
        .as_deref()
        .map(str::trim)
        .map(str::to_string);
    if next_shortcut.as_deref() == Some("") {
        return Err("The quick-access shortcut cannot be empty.".to_string());
    }
    if let Some(policy) = secret_cloud_policy.as_deref() {
        if policy != "block" && policy != "metadata_only" {
            return Err("Unknown secret cloud policy.".to_string());
        }
    }
    if let Some(theme) = theme.as_deref() {
        if !matches!(theme, "dark" | "light" | "system") {
            return Err("Unknown theme.".to_string());
        }
    }
    let next_storage_root = storage_root
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);

    // Pure settings first: nothing below this point can fail before the
    // fallible side effects, so a validation error cannot leave storage moved.
    if let Some(start_minimized) = start_minimized {
        cfg.start_minimized = start_minimized;
    }
    if let Some(enabled) = ai_enabled {
        cfg.ai_enabled = enabled;
    }
    if let Some(model) = ai_model.as_deref().map(str::trim).filter(|m| !m.is_empty()) {
        cfg.ai_model = model.to_string();
    }
    if let Some(model) = ai_fallback_model
        .as_deref()
        .map(str::trim)
        .filter(|m| !m.is_empty())
    {
        cfg.ai_fallback_model = model.to_string();
    }
    if let Some(policy) = secret_cloud_policy.as_deref() {
        cfg.secret_cloud_policy = policy.to_string();
    }
    if let Some(respect) = respect_password_managers {
        cfg.respect_password_managers = respect;
    }
    if let Some(apps) = excluded_apps {
        cfg.excluded_apps = apps
            .into_iter()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
            .take(64)
            .collect();
    }
    if let Some(retention) = retention_days {
        cfg.retention_days = if retention > 0 {
            Some(retention.min(3650))
        } else {
            None
        };
    }
    if let Some(theme) = theme.as_deref() {
        cfg.theme = theme.to_string();
    }

    // Register the shortcut before moving storage. A rejected shortcut then
    // leaves the existing storage root untouched.
    let shortcut_changed = next_shortcut
        .as_deref()
        .is_some_and(|shortcut| shortcut != previous_shortcut);
    if let Some(shortcut) = next_shortcut.as_deref() {
        if shortcut_changed {
            if let Err(err) = crate::shortcut::register(&app, shortcut) {
                let _ = crate::shortcut::register(&app, &previous_shortcut);
                return Err(err);
            }
            cfg.overlay_shortcut = shortcut.to_string();
        }
    }

    if let Some(root) = next_storage_root.as_deref() {
        if let Err(err) = apply_storage_root(state.inner(), root) {
            if shortcut_changed {
                let _ = crate::shortcut::register(&app, &previous_shortcut);
            }
            return Err(err);
        }
        cfg.storage_root = root.to_string();
    }

    if let Some(autostart) = autostart {
        cfg.autostart = autostart;
        apply_autostart(&app, autostart);
    }

    if let Err(err) = config::save_config(&cfg) {
        if shortcut_changed {
            let _ = crate::shortcut::register(&app, &previous_shortcut);
        }
        if cfg.autostart != previous_autostart {
            apply_autostart(&app, previous_autostart);
        }
        return Err(err);
    }
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        *guard = cfg.clone();
    }

    if !previous_ai_enabled && cfg.ai_enabled {
        ai::queue_recent_local(&app, 25);
    }

    if previous_retention != cfg.retention_days {
        if let Some(days) = cfg.retention_days {
            let before = crate::now_ms() - days * 86_400_000;
            let paths = state
                .paths
                .lock()
                .map_err(|_| "Storage is busy.".to_string())?
                .clone();
            let removed = {
                let conn = state
                    .db
                    .lock()
                    .map_err(|_| "Database is busy.".to_string())?;
                queries::prune_unpinned(&conn, before)
                    .map_err(|e| format!("Could not prune old clips: {e}"))?
            };
            for (media_path, thumb_path) in &removed {
                media::delete_paths(&paths, media_path.as_deref(), thumb_path.as_deref());
            }
            if !removed.is_empty() {
                let _ = app.emit("clips-cleared", serde_json::json!({ "count": removed.len() }));
            }
        }
    }

    let snapshot = settings_snapshot(state.inner())?;
    let _ = app.emit("settings-updated", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn save_ai_api_key(
    app: AppHandle,
    state: State<'_, AppState>,
    key: String,
) -> Result<AppSettings, String> {
    let key = key.trim().to_string();
    if key.len() < 20 {
        return Err("Paste a valid Gemini API key.".to_string());
    }
    let models = gemini_client::fetch_models(&key).await?;
    config::save_ai_key(&key)?;
    {
        let mut guard = state
            .ai_key
            .write()
            .map_err(|_| "API key state is locked.".to_string())?;
        *guard = Some(key);
    }
    let mut cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    apply_models(&mut cfg, models);
    cfg.ai_provider = config::AI_PROVIDER.to_string();
    config::save_config(&cfg)?;
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        *guard = cfg;
    }
    ai::queue_recent_local(&app, 25);
    let snapshot = settings_snapshot(state.inner())?;
    let _ = app.emit("settings-updated", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub fn delete_ai_api_key(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    config::delete_ai_key()?;
    {
        let mut guard = state
            .ai_key
            .write()
            .map_err(|_| "API key state is locked.".to_string())?;
        *guard = None;
    }
    let mut cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    cfg.ai_models.clear();
    config::save_config(&cfg)?;
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        *guard = cfg;
    }
    let snapshot = settings_snapshot(state.inner())?;
    let _ = app.emit("settings-updated", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn fetch_ai_models(state: State<'_, AppState>) -> Result<Vec<AiModelInfo>, String> {
    let key = state
        .ai_key
        .read()
        .map_err(|_| "API key state is locked.".to_string())?
        .clone()
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| "Add a Gemini API key first.".to_string())?;
    let models = gemini_client::fetch_models(&key).await?;
    let mut cfg = state
        .config
        .lock()
        .map_err(|_| "Settings are locked.".to_string())?
        .clone();
    apply_models(&mut cfg, models.clone());
    config::save_config(&cfg)?;
    {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        *guard = cfg;
    }
    Ok(models)
}

#[tauri::command]
pub async fn regenerate_title(app: AppHandle, id: i64) -> Result<ClipItem, String> {
    ai::enrich_clip(&app, id, true).await
}

#[tauri::command]
pub fn update_clip(
    app: AppHandle,
    state: State<'_, AppState>,
    id: i64,
    title: Option<String>,
    tags: Option<Vec<String>>,
    pinned: Option<bool>,
) -> Result<ClipItem, String> {
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    let item = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        let changed = queries::update_meta(&conn, id, title.as_deref(), tags.as_deref(), pinned)
            .map_err(|e| format!("Could not update the clip: {e}"))?;
        if !changed {
            return Err("Nothing to update.".to_string());
        }
        queries::get_clip(&conn, Some(&paths), id)
            .map_err(|e| format!("Could not refresh the clip: {e}"))?
            .ok_or_else(|| "That clip no longer exists.".to_string())?
    };
    let _ = app.emit("clip-updated", &item);
    Ok(item)
}

#[tauri::command]
pub fn delete_clip(app: AppHandle, state: State<'_, AppState>, id: i64) -> Result<bool, String> {
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    let removed = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        queries::delete_clip(&conn, id).map_err(|e| format!("Could not delete the clip: {e}"))?
    };
    if let Some((media_path, thumb_path)) = removed {
        media::delete_paths(&paths, media_path.as_deref(), thumb_path.as_deref());
        let _ = app.emit("clip-removed", serde_json::json!({ "id": id }));
        Ok(true)
    } else {
        Ok(false)
    }
}

fn clear_with(
    app: &AppHandle,
    state: &AppState,
    mode: &str,
) -> Result<i64, String> {
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    let removed = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        match mode {
            "all" => queries::clear_all(&conn),
            _ => queries::clear_unpinned(&conn),
        }
        .map_err(|e| format!("Could not clear the history: {e}"))?
    };
    for (media_path, thumb_path) in &removed {
        media::delete_paths(&paths, media_path.as_deref(), thumb_path.as_deref());
    }
    let count = removed.len() as i64;
    if count > 0 {
        let _ = app.emit("clips-cleared", serde_json::json!({ "count": count }));
    }
    Ok(count)
}

#[tauri::command]
pub fn clear_unpinned(app: AppHandle, state: State<'_, AppState>) -> Result<i64, String> {
    clear_with(&app, state.inner(), "unpinned")
}

#[tauri::command]
pub fn clear_all(app: AppHandle, state: State<'_, AppState>) -> Result<i64, String> {
    clear_with(&app, state.inner(), "all")
}

pub fn apply_capture_paused(app: &AppHandle, paused: bool) -> Result<(), String> {
    let state = app.state::<AppState>();
    state.capture_paused.store(paused, Ordering::SeqCst);
    {
        let mut cfg = state
            .config
            .lock()
            .map_err(|_| "Settings are locked.".to_string())?;
        cfg.capture_paused = paused;
        config::save_config(&cfg)?;
    }
    tray::set_paused(app, paused);
    let _ = app.emit("capture-paused", paused);
    Ok(())
}

#[tauri::command]
pub fn set_capture_paused(app: AppHandle, paused: bool) -> Result<bool, String> {
    apply_capture_paused(&app, paused)?;
    Ok(paused)
}

fn copy_impl(app: &AppHandle, state: &AppState, id: i64) -> Result<(), String> {
    let paths = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .clone();
    let (detail, hash) = {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        let detail = queries::get_detail(&conn, &paths, id)
            .map_err(|e| format!("Could not load the clip: {e}"))?
            .ok_or_else(|| "That clip no longer exists.".to_string())?;
        let hash = queries::get_content_hash(&conn, id)
            .map_err(|e| format!("Could not load the clip hash: {e}"))?;
        (detail, hash)
    };

    let is_image = detail.clip.content_type == "image";
    let private = detail.clip.is_secret;
    state.mark_self_write(if is_image { None } else { hash });

    match detail.clip.content_type.as_str() {
        "image" => {
            let relative = detail
                .media_path
                .as_deref()
                .ok_or_else(|| "This image is missing from storage.".to_string())?;
            let (rgba, width, height) = media::load_rgba(&paths, relative)?;
            paste::write_image(rgba, width, height)?;
        }
        "files" => {
            let list: Vec<String> = detail
                .text_content
                .as_deref()
                .and_then(|raw| serde_json::from_str(raw).ok())
                .unwrap_or_default();
            paste::write_files(&list)?;
        }
        "html" => {
            let plain = detail.text_content.clone().unwrap_or_default();
            match detail.html_content.as_deref().filter(|html| !html.trim().is_empty()) {
                Some(html) => paste::write_html(
                    html,
                    &plain,
                    detail.clip.source_url.as_deref(),
                    private,
                )?,
                None => paste::write_text(&plain, private)?,
            }
        }
        _ => paste::write_text(detail.text_content.as_deref().unwrap_or(""), private)?,
    }

    {
        let conn = state
            .db
            .lock()
            .map_err(|_| "Database is busy.".to_string())?;
        queries::record_copy(&conn, id, crate::now_ms())
            .map_err(|e| format!("Could not update the clip: {e}"))?;
    }
    let _ = app.emit("clip-touched", serde_json::json!({ "id": id }));
    Ok(())
}

#[tauri::command]
pub fn copy_clip(app: AppHandle, state: State<'_, AppState>, id: i64) -> Result<(), String> {
    copy_impl(&app, state.inner(), id)
}

#[tauri::command]
pub fn paste_clip(app: AppHandle, state: State<'_, AppState>, id: i64) -> Result<(), String> {
    copy_impl(&app, state.inner(), id)?;
    let target = state.overlay_target.swap(0, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("overlay") {
        let _ = window.hide();
    }
    if target != 0 {
        let app_for_paste = app.clone();
        std::thread::spawn(move || {
            if !focus::paste_into_previous_window(target) {
                let _ = app_for_paste.emit("paste-failed", ());
            }
        });
    }
    Ok(())
}

#[tauri::command]
pub fn hide_overlay(app: AppHandle, state: State<'_, AppState>) {
    state.overlay_target.store(0, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("overlay") {
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) {
    crate::show_main_window(&app);
}

#[tauri::command]
pub fn open_quick_access(app: AppHandle) {
    crate::toggle_overlay(&app);
}

#[tauri::command]
pub fn open_storage_folder(state: State<'_, AppState>) -> Result<(), String> {
    let root = state
        .paths
        .lock()
        .map_err(|_| "Storage is busy.".to_string())?
        .root_string();
    std::process::Command::new("explorer.exe")
        .arg(root)
        .spawn()
        .map_err(|e| format!("Could not open the storage folder: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn export_backup(
    app: AppHandle,
    path: String,
    password: Option<String>,
) -> Result<BackupStats, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        backup::export_backup(state.inner(), &path, password.as_deref())
    })
    .await
    .map_err(|e| format!("The backup task failed: {e}"))?
}

#[tauri::command]
pub async fn import_backup(
    app: AppHandle,
    path: String,
    password: Option<String>,
) -> Result<BackupStats, String> {
    let app_for_task = app.clone();
    let stats = tauri::async_runtime::spawn_blocking(move || {
        let state = app_for_task.state::<AppState>();
        backup::import_backup(state.inner(), &path, password.as_deref())
    })
    .await
    .map_err(|e| format!("The restore task failed: {e}"))??;
    if stats.clips > 0 {
        let _ = app.emit("clips-imported", serde_json::json!({ "count": stats.clips }));
    }
    Ok(stats)
}

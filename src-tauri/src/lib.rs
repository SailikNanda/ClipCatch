mod ai;
mod backup;
mod classifier;
mod clipboard;
mod commands;
mod config;
mod context;
mod db;
mod media;
mod models;
mod shortcut;
mod state;
mod tray;

use crate::state::AppState;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicIsize, Ordering};
use std::sync::{Mutex, RwLock};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::ShortcutState;

/// Milliseconds since the Unix epoch, used for every stored timestamp.
pub fn now_ms() -> i64 {
    (time::OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000) as i64
}

pub fn run() {
    let cfg = config::load_config();
    let paths = config::init_storage(&cfg.storage_root)
        .or_else(|err| {
            let fallback = config::config_dir()
                .join("data")
                .to_string_lossy()
                .into_owned();
            eprintln!(
                "[ClipCatch] Storage {} is unavailable ({err}); using {fallback}.",
                cfg.storage_root
            );
            config::init_storage(&fallback)
        })
        .unwrap_or_else(|err| panic!("ClipCatch could not initialise storage: {err}"));

    let conn = db::schema::open(&paths.db)
        .unwrap_or_else(|err| panic!("ClipCatch could not open its database: {err}"));
    let ai_key = config::load_ai_key();
    let paused = cfg.capture_paused;
    let (ai_tx, ai_rx) = tokio::sync::mpsc::unbounded_channel();

    let state = AppState {
        db: Mutex::new(conn),
        config: Mutex::new(cfg),
        paths: Mutex::new(paths),
        ai_key: RwLock::new(ai_key),
        capture_paused: AtomicBool::new(paused),
        quitting: AtomicBool::new(false),
        ignore_next: Mutex::new(None),
        ai_tx,
        overlay_target: AtomicIsize::new(0),
        overlay_shown_at: AtomicI64::new(0),
        listener_started: AtomicBool::new(false),
    };

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        toggle_overlay(app);
                    }
                })
                .build(),
        )
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::list_clips,
            commands::get_clip,
            commands::get_facets,
            commands::get_settings,
            commands::complete_onboarding,
            commands::save_settings,
            commands::save_ai_api_key,
            commands::delete_ai_api_key,
            commands::fetch_ai_models,
            commands::regenerate_title,
            commands::update_clip,
            commands::delete_clip,
            commands::clear_unpinned,
            commands::clear_all,
            commands::set_capture_paused,
            commands::copy_clip,
            commands::paste_clip,
            commands::hide_overlay,
            commands::show_main_window,
            commands::open_quick_access,
            commands::open_storage_folder,
            commands::export_backup,
            commands::import_backup,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            ai::spawn_worker(handle.clone(), ai_rx);

            if let Err(err) = tray::build(&handle) {
                eprintln!("[ClipCatch] Could not create the tray icon: {err}");
            }
            tray::set_paused(&handle, handle.state::<AppState>().paused());

            let (shortcut_spec, autostart, start_minimized, retention, onboarding_complete) = {
                let state = handle.state::<AppState>();
                let cfg = state
                    .config
                    .lock()
                    .map(|cfg| cfg.clone())
                    .unwrap_or_default();
                (
                    cfg.overlay_shortcut,
                    cfg.autostart,
                    cfg.start_minimized,
                    cfg.retention_days,
                    cfg.onboarding_complete,
                )
            };
            if let Err(err) = shortcut::register(&handle, &shortcut_spec) {
                eprintln!("[ClipCatch] Quick-access shortcut not registered: {err}");
            }

            #[cfg(not(debug_assertions))]
            {
                use tauri_plugin_autostart::ManagerExt;
                let manager = handle.autolaunch();
                let _ = if autostart {
                    manager.enable()
                } else {
                    manager.disable()
                };
            }
            #[cfg(debug_assertions)]
            {
                let _ = autostart;
            }

            if let Some(days) = retention.filter(|days| *days > 0) {
                prune_retention(&handle, days);
            }

            if onboarding_complete {
                start_clipboard_listener(&handle);
            }

            let launched_minimized = std::env::args().any(|arg| arg == "--minimized");
            if !onboarding_complete || (!start_minimized && !launched_minimized) {
                show_main_window(&handle);
            }

            Ok(())
        })
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => {
                let quitting = window
                    .app_handle()
                    .state::<AppState>()
                    .quitting
                    .load(Ordering::SeqCst);
                if !quitting {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            tauri::WindowEvent::Focused(false) if window.label() == "overlay" => {
                let state = window.app_handle().state::<AppState>();
                let shown_at = state.overlay_shown_at.load(Ordering::SeqCst);
                let now = crate::now_ms();
                if now.saturating_sub(shown_at) > 350 {
                    state.overlay_target.store(0, Ordering::SeqCst);
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("ClipCatch failed to start");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            let state = app_handle.state::<AppState>();
            if let Ok(conn) = state.db.lock() {
                let _ = db::schema::checkpoint(&conn);
            }
            if let Ok(cfg) = state.config.lock() {
                let _ = config::save_config(&cfg);
            };
        }
    });
}

pub fn start_clipboard_listener(app: &AppHandle) {
    let state = app.state::<AppState>();
    if state.listener_started.swap(true, Ordering::SeqCst) {
        return;
    }
    clipboard::listener::spawn(app.clone());
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        let _ = app.emit("main-opened", ());
    }
}

pub fn toggle_overlay(app: &AppHandle) {
    let Some(window) = app.get_webview_window("overlay") else {
        return;
    };
    if window.is_visible().unwrap_or(false) {
        let state = app.state::<AppState>();
        state.overlay_target.store(0, Ordering::SeqCst);
        let _ = window.hide();
    } else {
        show_overlay(app);
    }
}

fn show_overlay(app: &AppHandle) {
    let state = app.state::<AppState>();
    let onboarding_complete = state
        .config
        .lock()
        .map(|cfg| cfg.onboarding_complete)
        .unwrap_or(true);
    if !onboarding_complete {
        show_main_window(app);
        return;
    }

    let Some(window) = app.get_webview_window("overlay") else {
        return;
    };

    let foreground = context::win32_window::foreground_hwnd();
    let target = if foreground == 0 || is_clipcatch_window(app, foreground) {
        0
    } else {
        foreground
    };
    state.overlay_target.store(target, Ordering::SeqCst);
    state
        .overlay_shown_at
        .store(crate::now_ms(), Ordering::SeqCst);

    if let Some((left, top, width, height)) = context::win32_window::cursor_work_area() {
        if let Ok(scale) = window.scale_factor() {
            let overlay_width = (680.0 * scale) as i32;
            let overlay_height = (520.0 * scale) as i32;
            let x = left + ((width - overlay_width) / 2).max(0);
            let y = top + ((height - overlay_height) / 5).max(16);
            let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
        }
    }

    let _ = window.show();
    let _ = window.set_focus();
    let _ = window.emit("overlay-opened", ());
}

fn is_clipcatch_window(app: &AppHandle, hwnd: isize) -> bool {
    for label in ["main", "overlay"] {
        if let Some(window) = app.get_webview_window(label) {
            if let Ok(handle) = window.hwnd() {
                if handle.0 as isize == hwnd {
                    return true;
                }
            }
        }
    }
    false
}

fn prune_retention(app: &AppHandle, days: i64) {
    let state = app.state::<AppState>();
    let Ok(paths) = state.paths.lock().map(|paths| paths.clone()) else {
        return;
    };
    let before = crate::now_ms() - days * 86_400_000;
    let removed = {
        let Ok(conn) = state.db.lock() else {
            return;
        };
        db::queries::prune_unpinned(&conn, before).unwrap_or_default()
    };
    for (media_path, thumb_path) in &removed {
        media::delete_paths(&paths, media_path.as_deref(), thumb_path.as_deref());
    }
    if !removed.is_empty() {
        let _ = app.emit("clips-cleared", serde_json::json!({ "count": removed.len() }));
    }
}

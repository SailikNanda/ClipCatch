use crate::commands;
use crate::state::AppState;
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Wry};

#[derive(Default)]
pub struct TrayState {
    pause_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let paused = app.state::<AppState>().paused();
    app.manage(TrayState::default());

    let open = MenuItem::with_id(app, "open", "Open ClipVault", true, None::<&str>)?;
    let quick = MenuItem::with_id(app, "quick", "Quick Access", true, None::<&str>)?;
    let pause = CheckMenuItem::with_id(app, "pause", "Pause capture", true, paused, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit ClipVault", true, None::<&str>)?;
    let first_separator = PredefinedMenuItem::separator(app)?;
    let second_separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &quick,
            &first_separator,
            &pause,
            &settings,
            &second_separator,
            &quit,
        ],
    )?;

    if let Some(state) = app.try_state::<TrayState>() {
        if let Ok(mut slot) = state.pause_item.lock() {
            *slot = Some(pause);
        }
    }

    let mut builder = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip(if paused {
            "ClipVault — capture paused"
        } else {
            "ClipVault — clipboard history"
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => crate::show_main_window(app),
            "quick" => crate::toggle_overlay(app),
            "pause" => {
                let state = app.state::<AppState>();
                let next = !state.paused();
                if let Err(err) = commands::apply_capture_paused(app, next) {
                    eprintln!("[ClipVault] Could not toggle capture: {err}");
                }
            }
            "settings" => {
                crate::show_main_window(app);
                let _ = app.emit("open-settings", ());
            }
            "quit" => {
                let state = app.state::<AppState>();
                state.quitting.store(true, Ordering::SeqCst);
                if let Ok(cfg) = state.config.lock() {
                    let _ = crate::config::save_config(&cfg);
                }
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(base_icon(icon));
    }
    builder.build(app)?;
    if paused {
        set_paused(app, true);
    }
    Ok(())
}

pub fn set_paused(app: &AppHandle, paused: bool) {
    if let Some(state) = app.try_state::<TrayState>() {
        if let Ok(item) = state.pause_item.lock() {
            if let Some(item) = item.as_ref() {
                let _ = item.set_checked(paused);
            }
        }
    }
    let Some(tray) = app.tray_by_id("main") else {
        return;
    };
    let icon = app.default_window_icon().map(|base| {
        if paused {
            paused_icon(base)
        } else {
            base_icon(base)
        }
    });
    let _ = tray.set_icon(icon);
    let _ = tray.set_tooltip(Some(if paused {
        "ClipVault — capture paused"
    } else {
        "ClipVault — clipboard history"
    }));
}

fn base_icon(icon: &tauri::image::Image<'_>) -> tauri::image::Image<'static> {
    tauri::image::Image::new_owned(icon.rgba().to_vec(), icon.width(), icon.height())
}

/// Adds a small amber pause badge to the tray icon so a paused vault is visible
/// at a glance without changing the app window icon.
fn paused_icon(icon: &tauri::image::Image<'_>) -> tauri::image::Image<'static> {
    let width = icon.width().max(1);
    let height = icon.height().max(1);
    let mut rgba = icon.rgba().to_vec();
    let size = (width.min(height) / 2).max(8);
    let center_x = width as i32 - (size as i32 / 2);
    let center_y = height as i32 - (size as i32 / 2);
    let radius = size as f32 / 2.0;
    let radius_sq = radius * radius;

    let mut set_pixel = |x: i32, y: i32, color: [u8; 4]| {
        if x < 0 || y < 0 || x >= width as i32 || y >= height as i32 {
            return;
        }
        let index = ((y as u32 * width + x as u32) * 4) as usize;
        if index + 3 < rgba.len() {
            rgba[index] = color[0];
            rgba[index + 1] = color[1];
            rgba[index + 2] = color[2];
            rgba[index + 3] = color[3];
        }
    };

    for y in (center_y - size as i32).max(0)..=(center_y + size as i32).min(height as i32 - 1) {
        for x in (center_x - size as i32).max(0)..=(center_x + size as i32).min(width as i32 - 1) {
            let dx = (x - center_x) as f32;
            let dy = (y - center_y) as f32;
            if dx * dx + dy * dy <= radius_sq {
                set_pixel(x, y, [234, 88, 12, 255]);
            }
        }
    }

    let bar_width = (size / 5).max(2) as i32;
    let bar_height = (size * 2 / 5).max(3) as i32;
    let gap = (size / 8).max(1) as i32;
    let top = center_y - bar_height / 2;
    for offset in [-gap - bar_width, gap] {
        for y in top..(top + bar_height) {
            for x in (center_x + offset)..(center_x + offset + bar_width) {
                set_pixel(x, y, [15, 23, 42, 255]);
            }
        }
    }

    tauri::image::Image::new_owned(rgba, width, height)
}

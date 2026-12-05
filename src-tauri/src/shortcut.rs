use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut};

/// Parses and registers the single quick-access shortcut. The previous
/// registration is removed first so a settings change takes effect immediately.
pub fn register(app: &AppHandle, spec: &str) -> Result<Shortcut, String> {
    let spec = spec.trim();
    let shortcut: Shortcut = spec
        .parse()
        .map_err(|_| format!("'{spec}' is not a valid shortcut. Try Alt+V or Ctrl+Shift+V."))?;

    let has_command_modifier = shortcut
        .mods
        .intersects(Modifiers::ALT | Modifiers::CONTROL | Modifiers::SUPER);
    if !has_command_modifier {
        return Err("Include Alt, Ctrl or the Windows key in the shortcut.".to_string());
    }

    let manager = app.global_shortcut();
    let _ = manager.unregister_all();
    manager
        .register(shortcut)
        .map_err(|e| format!("Windows refused the shortcut '{spec}': {e}"))?;
    Ok(shortcut)
}

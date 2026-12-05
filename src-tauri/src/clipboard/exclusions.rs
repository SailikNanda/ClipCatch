#![cfg(windows)]

use std::path::Path;
use windows_sys::Win32::Foundation::HGLOBAL;

/// Returns true when the copied payload includes a Windows "do not monitor"
/// marker or is flagged as private by the source application.
///
/// MUST be called while the clipboard is open.
pub fn has_exclusion_format(formats: &[u32]) -> bool {
    let checks: [(&str, bool); 4] = [
        ("ExcludeClipboardContentFromMonitorProcessing", false),
        ("Clipboard Viewer Ignore", false),
        ("CanIncludeInClipboardHistory", true),
        ("CanUploadToCloudClipboard", true),
    ];

    for (name, check_value) in checks {
        let id = register_format(name);
        if id == 0 || !formats.contains(&id) {
            continue;
        }
        if !check_value {
            return true;
        }
        // A present DWORD of 0 means "do not include / upload".
        let handle = unsafe {
            windows_sys::Win32::System::DataExchange::GetClipboardData(id)
        };
        if handle == 0 {
            return true;
        }
        unsafe {
            // Never read past the end of a clipboard block controlled by
            // another process. A missing/short DWORD is treated as private.
            let size = windows_sys::Win32::System::Memory::GlobalSize(handle as HGLOBAL);
            if size < std::mem::size_of::<u32>() {
                return true;
            }
            let ptr = windows_sys::Win32::System::Memory::GlobalLock(handle as HGLOBAL);
            if ptr.is_null() {
                return true;
            }
            let value = std::ptr::read_unaligned(ptr as *const u32);
            let _ = windows_sys::Win32::System::Memory::GlobalUnlock(handle as HGLOBAL);
            if value == 0 {
                return true;
            }
        }
    }
    false
}

pub fn is_process_excluded(app: Option<&str>, excluded: &[String]) -> bool {
    let Some(app) = app else {
        return false;
    };
    let app_name = Path::new(app)
        .file_name()
        .map(|name| name.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_else(|| app.to_ascii_lowercase());
    let app_stem = app_name.trim_end_matches(".exe");

    for entry in excluded {
        let trimmed = entry.trim();
        if trimmed.is_empty() {
            continue;
        }
        let entry_name = Path::new(trimmed)
            .file_name()
            .map(|name| name.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_else(|| trimmed.to_ascii_lowercase());
        let entry_stem = entry_name.trim_end_matches(".exe");
        if app_name == entry_name || app_stem == entry_stem {
            return true;
        }
    }
    false
}

pub fn register_format(name: &str) -> u32 {
    let wide = to_wide(name);
    unsafe { windows_sys::Win32::System::DataExchange::RegisterClipboardFormatW(wide.as_ptr()) }
}

pub fn to_wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

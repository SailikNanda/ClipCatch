#![cfg(windows)]

use crate::classifier::clean_source_url;
use crate::clipboard::exclusions;
use std::time::Duration;

const CF_UNICODETEXT: u32 = 13;
const CF_HDROP: u32 = 15;

fn open_clipboard() -> Result<(), String> {
    for _ in 0..6 {
        let opened = unsafe {
            windows_sys::Win32::System::DataExchange::OpenClipboard(0)
        };
        if opened != 0 {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(25));
    }
    Err("Could not open the Windows clipboard. Try copying again.".to_string())
}

/// Mark the current clipboard payload as private so Windows does not copy it
/// into clipboard history or upload it to the Cloud Clipboard. Must be called
/// while the clipboard is open.
unsafe fn mark_private() -> Result<(), String> {
    for name in [
        "CanIncludeInClipboardHistory",
        "CanUploadToCloudClipboard",
    ] {
        let format = exclusions::register_format(name);
        if format == 0 {
            continue;
        }
        let value = 0u32.to_ne_bytes();
        put_bytes(format, &value, "clipboard privacy flag")?;
    }
    Ok(())
}

pub fn write_text(text: &str, private: bool) -> Result<(), String> {
    let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    let bytes: Vec<u8> = wide.iter().flat_map(|unit| unit.to_ne_bytes()).collect();

    unsafe {
        open_clipboard()?;
        let result = (|| -> Result<(), String> {
            if windows_sys::Win32::System::DataExchange::EmptyClipboard() == 0 {
                return Err("Windows rejected the clipboard update.".to_string());
            }
            put_bytes(CF_UNICODETEXT, &bytes, "text")?;
            if private {
                mark_private()?;
            }
            Ok(())
        })();
        if result.is_err() {
            let _ = windows_sys::Win32::System::DataExchange::EmptyClipboard();
        }
        windows_sys::Win32::System::DataExchange::CloseClipboard();
        result
    }
}

pub fn write_files(paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        return Err("There are no files to copy.".to_string());
    }

    // DROPFILES header (20 bytes) followed by a double-null-terminated UTF-16 list.
    let mut bytes: Vec<u8> = Vec::new();
    bytes.extend_from_slice(&20u32.to_le_bytes());
    bytes.extend_from_slice(&0i32.to_le_bytes());
    bytes.extend_from_slice(&0i32.to_le_bytes());
    bytes.extend_from_slice(&0i32.to_le_bytes());
    bytes.extend_from_slice(&1i32.to_le_bytes());
    for path in paths {
        for unit in path.encode_utf16().chain(std::iter::once(0)) {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
    }
    bytes.extend_from_slice(&0u16.to_le_bytes());

    unsafe {
        open_clipboard()?;
        let result = (|| -> Result<(), String> {
            if windows_sys::Win32::System::DataExchange::EmptyClipboard() == 0 {
                return Err("Windows rejected the clipboard update.".to_string());
            }
            put_bytes(CF_HDROP, &bytes, "file list")
        })();
        if result.is_err() {
            let _ = windows_sys::Win32::System::DataExchange::EmptyClipboard();
        }
        windows_sys::Win32::System::DataExchange::CloseClipboard();
        result
    }
}

/// Places both an HTML fragment (CF_HTML) and its plain-text equivalent on the
/// clipboard so formatted clips keep their structure when pasted into rich
/// editors and fall back gracefully everywhere else.
///
/// Clipboard HTML is untrusted input. It is sanitized before being written back
/// to the clipboard so scripts, event handlers and `javascript:` URLs do not
/// travel from a web page into a rich editor.
pub fn write_html(
    html: &str,
    plain: &str,
    source_url: Option<&str>,
    private: bool,
) -> Result<(), String> {
    let cleaned = ammonia::clean(html);
    if cleaned.trim().is_empty() {
        return write_text(plain, private);
    }

    let html_format = exclusions::register_format("HTML Format");
    if html_format == 0 {
        return write_text(plain, private);
    }

    let source_line = source_url
        .and_then(clean_source_url)
        .map(|url| format!("SourceURL:{url}\r\n"))
        .unwrap_or_default();
    let header_len = "Version:0.9\r\n".len()
        + "StartHTML:0000000000\r\n".len()
        + "EndHTML:0000000000\r\n".len()
        + "StartFragment:0000000000\r\n".len()
        + "EndFragment:0000000000\r\n".len()
        + source_line.len();
    let html_open = "<html><body><!--StartFragment-->";
    let html_close = "<!--EndFragment--></body></html>";
    let start_html = header_len;
    let start_fragment = start_html + html_open.len();
    let end_fragment = start_fragment + cleaned.len();
    let end_html = end_fragment + html_close.len();
    let header = format!(
        "Version:0.9\r\nStartHTML:{start_html:010}\r\nEndHTML:{end_html:010}\r\nStartFragment:{start_fragment:010}\r\nEndFragment:{end_fragment:010}\r\n{source_line}"
    );
    let payload = format!("{header}{html_open}{cleaned}{html_close}");
    let wide: Vec<u16> = plain.encode_utf16().chain(std::iter::once(0)).collect();
    let wide_bytes: Vec<u8> = wide.iter().flat_map(|unit| unit.to_ne_bytes()).collect();

    unsafe {
        open_clipboard()?;
        let result = (|| -> Result<(), String> {
            if windows_sys::Win32::System::DataExchange::EmptyClipboard() == 0 {
                return Err("Windows rejected the clipboard update.".to_string());
            }
            put_bytes(html_format, payload.as_bytes(), "formatted text")?;
            if !plain.trim().is_empty() {
                put_bytes(CF_UNICODETEXT, &wide_bytes, "text")?;
            }
            if private {
                mark_private()?;
            }
            Ok(())
        })();
        if result.is_err() {
            let _ = windows_sys::Win32::System::DataExchange::EmptyClipboard();
        }
        windows_sys::Win32::System::DataExchange::CloseClipboard();
        result
    }
}

pub fn write_image(rgba: Vec<u8>, width: u32, height: u32) -> Result<(), String> {
    let mut clipboard = arboard::Clipboard::new()
        .map_err(|e| format!("Could not open the Windows clipboard: {e}"))?;
    clipboard
        .set_image(arboard::ImageData {
            width: width as usize,
            height: height as usize,
            bytes: std::borrow::Cow::Owned(rgba),
        })
        .map_err(|e| format!("Windows rejected the clipboard image: {e}"))
}

/// Caller must hold the clipboard open and have called `EmptyClipboard`.
unsafe fn put_bytes(format: u32, bytes: &[u8], label: &str) -> Result<(), String> {
    use windows_sys::Win32::Foundation::GlobalFree;
    use windows_sys::Win32::System::Memory::{
        GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE,
    };

    let handle = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1));
    if handle.is_null() {
        return Err("Unable to allocate clipboard memory.".to_string());
    }
    let pointer = GlobalLock(handle);
    if pointer.is_null() {
        GlobalFree(handle);
        return Err("Unable to lock clipboard memory.".to_string());
    }
    std::ptr::copy_nonoverlapping(bytes.as_ptr(), pointer as *mut u8, bytes.len());
    let _ = GlobalUnlock(handle);
    let stored = windows_sys::Win32::System::DataExchange::SetClipboardData(format, handle as isize);
    if stored == 0 {
        GlobalFree(handle);
        return Err(format!("Windows rejected the clipboard {label}."));
    }
    Ok(())
}

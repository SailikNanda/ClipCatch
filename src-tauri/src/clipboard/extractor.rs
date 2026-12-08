#![cfg(windows)]

use crate::classifier::{clean_source_url, html_to_text};
use crate::clipboard::exclusions;
use crate::context::win32_window;
use std::time::Duration;
use windows_sys::Win32::Foundation::HGLOBAL;

pub const CF_UNICODETEXT: u32 = 13;
pub const CF_HDROP: u32 = 15;
const CF_DIB: u32 = 8;
const CF_DIBV5: u32 = 17;

/// Clipboard payloads come from other applications and are untrusted. These
/// caps keep a malicious or accidental multi-gigabyte copy from exhausting
/// memory before the UI can show a size warning.
const MAX_TEXT_BYTES: usize = 8 * 1024 * 1024;
const MAX_HTML_BYTES: usize = 8 * 1024 * 1024;
const MAX_FILES: usize = 1_000;
const MAX_FILE_PATH_UNITS: u32 = 32_768;
const MAX_IMAGE_PIXELS: u64 = 40_000_000;

#[derive(Debug, Clone, Default)]
pub struct RawCapture {
    pub text: Option<String>,
    pub html: Option<String>,
    pub files: Option<Vec<String>>,
    pub source_url: Option<String>,
    pub image: Option<ClipboardImage>,
    /// Executable that owns the clipboard snapshot, resolved while the
    /// clipboard is open. Used for process exclusions; the foreground app can
    /// already have changed by the time the listener finishes its settle delay.
    pub owner_app: Option<String>,
    /// True when the plain text was synthesized from HTML because the source
    /// application did not provide CF_UNICODETEXT.
    pub from_html: bool,
}

#[derive(Debug, Clone)]
pub struct ClipboardImage {
    pub rgba: Vec<u8>,
    pub width: u32,
    pub height: u32,
}

pub fn read_clipboard(respect_password_managers: bool) -> Result<Option<RawCapture>, String> {
    let mut opened = false;
    for _ in 0..5 {
        let ok = unsafe { windows_sys::Win32::System::DataExchange::OpenClipboard(0) };
        if ok != 0 {
            opened = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    if !opened {
        return Err("The clipboard is locked by another app.".to_string());
    }

    // The clipboard sequence identifies the snapshot that is open right now.
    // Image decoding reopens the clipboard through arboard, so compare the
    // sequence afterwards and discard the image if another copy landed.
    let sequence = unsafe {
        windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber()
    };
    let result = read_open_clipboard(respect_password_managers);

    unsafe {
        windows_sys::Win32::System::DataExchange::CloseClipboard();
    }

    let mut capture = result?;
    if let Some(capture) = capture.as_mut() {
        // Prefer files, then text, then images. HTML alone still makes a good clip.
        let has_text = capture
            .text
            .as_ref()
            .map(|t| !t.trim().is_empty())
            .unwrap_or(false);
        let has_files = capture
            .files
            .as_ref()
            .map(|f| !f.is_empty())
            .unwrap_or(false);
        if !has_text && !has_files {
            if let Some(image) = read_image() {
                let unchanged = unsafe {
                    windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber()
                } == sequence;
                if !unchanged {
                    // The exclusion decision and the image we just read belong
                    // to different clipboard snapshots. Drop it; the update for
                    // the new snapshot will arrive through the listener.
                    return Ok(None);
                }
                capture.image = Some(image);
            }
        }
        if !has_text && !has_files && capture.image.is_none() {
            if let Some(html) = capture.html.as_deref() {
                let plain = html_to_text(html);
                if !plain.trim().is_empty() {
                    capture.text = Some(plain);
                    capture.from_html = true;
                }
            }
        }
        if capture.text.is_none() && capture.files.is_none() && capture.image.is_none() {
            return Ok(None);
        }
    }
    Ok(capture)
}

fn read_open_clipboard(respect_password_managers: bool) -> Result<Option<RawCapture>, String> {
    unsafe {
        let mut formats = Vec::new();
        let mut format = windows_sys::Win32::System::DataExchange::EnumClipboardFormats(0);
        while format != 0 {
            formats.push(format);
            format = windows_sys::Win32::System::DataExchange::EnumClipboardFormats(format);
        }

        if respect_password_managers && exclusions::has_exclusion_format(&formats) {
            return Ok(None);
        }

        // Read the owner while the clipboard is open so process exclusions use
        // the app that supplied this snapshot, not whichever app has focus now.
        let owner_app = {
            let owner = windows_sys::Win32::System::DataExchange::GetClipboardOwner();
            if owner == 0 {
                None
            } else {
                win32_window::process_name_for_window(owner)
            }
        };

        let text = if formats.contains(&CF_UNICODETEXT) {
            read_unicode_text()
        } else {
            None
        };

        let html_format = exclusions::register_format("HTML Format");
        let (html, source_url) = if html_format != 0 && formats.contains(&html_format) {
            read_html(html_format)
                .map(|payload| (Some(payload.html), payload.source_url))
                .unwrap_or((None, None))
        } else {
            (None, None)
        };

        let files = if formats.contains(&CF_HDROP) {
            read_files()
        } else {
            None
        };

        let png_format = exclusions::register_format("PNG");
        let has_image = formats.contains(&CF_DIB)
            || formats.contains(&CF_DIBV5)
            || (png_format != 0 && formats.contains(&png_format));

        if text.is_none() && files.is_none() && html.is_none() && !has_image {
            return Ok(None);
        }

        Ok(Some(RawCapture {
            text,
            html,
            files,
            source_url,
            image: None,
            owner_app,
            from_html: false,
        }))
    }
}

unsafe fn read_unicode_text() -> Option<String> {
    let handle = windows_sys::Win32::System::DataExchange::GetClipboardData(CF_UNICODETEXT);
    if handle == 0 {
        return None;
    }
    let size = windows_sys::Win32::System::Memory::GlobalSize(handle as HGLOBAL);
    if size < 2 {
        return None;
    }
    let size = size.min(MAX_TEXT_BYTES);
    let pointer = windows_sys::Win32::System::Memory::GlobalLock(handle as HGLOBAL);
    if pointer.is_null() {
        return None;
    }
    let bytes = std::slice::from_raw_parts(pointer as *const u8, size).to_vec();
    let _ = windows_sys::Win32::System::Memory::GlobalUnlock(handle as HGLOBAL);

    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|chunk| u16::from_ne_bytes([chunk[0], chunk[1]]))
        .collect();
    let end = units.iter().position(|&u| u == 0).unwrap_or(units.len());
    let text = String::from_utf16_lossy(&units[..end]);
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

unsafe fn read_files() -> Option<Vec<String>> {
    use windows_sys::Win32::UI::Shell::DragQueryFileW;
    let handle = windows_sys::Win32::System::DataExchange::GetClipboardData(CF_HDROP);
    if handle == 0 {
        return None;
    }
    let count = DragQueryFileW(handle, u32::MAX, std::ptr::null_mut(), 0);
    if count == 0 {
        return None;
    }
    let mut files = Vec::new();
    for index in 0..count.min(MAX_FILES as u32) {
        let length = DragQueryFileW(handle, index, std::ptr::null_mut(), 0);
        if length == 0 || length > MAX_FILE_PATH_UNITS {
            continue;
        }
        let mut buffer = vec![0u16; (length as usize) + 1];
        let copied = DragQueryFileW(handle, index, buffer.as_mut_ptr(), buffer.len() as u32);
        if copied == 0 {
            continue;
        }
        let path = String::from_utf16_lossy(&buffer[..copied as usize]);
        if !path.trim().is_empty() {
            files.push(path);
        }
    }
    if files.is_empty() {
        None
    } else {
        Some(files)
    }
}

struct HtmlPayload {
    html: String,
    source_url: Option<String>,
}

unsafe fn read_html(format: u32) -> Option<HtmlPayload> {
    let handle = windows_sys::Win32::System::DataExchange::GetClipboardData(format);
    if handle == 0 {
        return None;
    }
    let size = windows_sys::Win32::System::Memory::GlobalSize(handle as HGLOBAL);
    if size == 0 {
        return None;
    }
    let size = size.min(MAX_HTML_BYTES);
    let pointer = windows_sys::Win32::System::Memory::GlobalLock(handle as HGLOBAL);
    if pointer.is_null() {
        return None;
    }
    let bytes = std::slice::from_raw_parts(pointer as *const u8, size).to_vec();
    let _ = windows_sys::Win32::System::Memory::GlobalUnlock(handle as HGLOBAL);

    let header_len = bytes.len().min(4096);
    let header = String::from_utf8_lossy(&bytes[..header_len]);
    let source_url = header_lines(&header)
        .find_map(|line| line.trim().strip_prefix("SourceURL:"))
        .and_then(clean_source_url);

    let start = header_value(&header, "StartFragment")
        .or_else(|| header_value(&header, "StartHTML"))
        .unwrap_or(0);
    let end = header_value(&header, "EndFragment")
        .or_else(|| header_value(&header, "EndHTML"))
        .unwrap_or(bytes.len());

    let html = if start > 0 && end > start && end <= bytes.len() {
        String::from_utf8_lossy(&bytes[start..end]).into_owned()
    } else if !header.trim_start().starts_with("Version:") {
        // Some apps publish plain HTML without the CF_HTML header block.
        String::from_utf8_lossy(&bytes).into_owned()
    } else {
        // Never persist the raw CF_HTML header as clip content: it can contain
        // an unredacted SourceURL alongside the fragment offsets.
        String::new()
    };

    let html: String = html.chars().take(1_000_000).collect();
    Some(HtmlPayload { html, source_url })
}

fn header_lines(header: &str) -> impl Iterator<Item = &str> + '_ {
    // CF_HTML headers are usually CRLF-delimited, but the format does not
    // require LF at all. Splitting on either byte keeps lone-CR headers usable
    // without letting an unparsed header become clip content.
    header
        .split(|character| character == '\r' || character == '\n')
        .filter(|line| !line.is_empty())
}

fn header_value(header: &str, key: &str) -> Option<usize> {
    header_lines(header).find_map(|line| {
        line.trim()
            .strip_prefix(key)
            .and_then(|rest| rest.trim_start().strip_prefix(':'))
            .and_then(|value| value.trim().parse::<usize>().ok())
    })
}

fn read_image() -> Option<ClipboardImage> {
    let mut clipboard = arboard::Clipboard::new().ok()?;
    let image = clipboard.get_image().ok()?;
    if image.width == 0 || image.height == 0 {
        return None;
    }
    let width = u32::try_from(image.width).ok()?;
    let height = u32::try_from(image.height).ok()?;
    if (width as u64) * (height as u64) > MAX_IMAGE_PIXELS {
        return None;
    }
    let bytes = image.bytes.into_owned();
    let expected = (width as usize)
        .checked_mul(height as usize)?
        .checked_mul(4)?;
    if bytes.len() != expected {
        return None;
    }
    Some(ClipboardImage {
        rgba: bytes,
        width,
        height,
    })
}

#[cfg(test)]
mod tests {
    use super::header_value;

    #[test]
    fn cf_html_offsets_include_their_colon() {
        let header = "Version:0.9\r\nStartHTML:0000000105\r\nEndHTML:0000000205\r\nStartFragment:0000000141\r\nEndFragment:0000000189\r\n";
        assert_eq!(header_value(header, "StartHTML"), Some(105));
        assert_eq!(header_value(header, "EndHTML"), Some(205));
        assert_eq!(header_value(header, "StartFragment"), Some(141));
        assert_eq!(header_value(header, "EndFragment"), Some(189));
    }

    #[test]
    fn malformed_offsets_are_ignored() {
        let header = "Version:0.9\r\nStartFragment:not-a-number\r\n";
        assert_eq!(header_value(header, "StartFragment"), None);
        assert_eq!(header_value(header, "EndFragment"), None);
    }

    #[test]
    fn lone_cr_headers_are_parsed() {
        let header = "Version:0.9\rStartFragment:141\rEndFragment:189\r";
        assert_eq!(header_value(header, "StartFragment"), Some(141));
        assert_eq!(header_value(header, "EndFragment"), Some(189));
    }
}

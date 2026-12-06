#![cfg(windows)]

use crate::clipboard::capture;
use std::ffi::c_void;
use tauri::AppHandle;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::DataExchange::AddClipboardFormatListener;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, PeekMessageW, RegisterClassW,
    TranslateMessage, MSG, PM_REMOVE, WNDCLASSW,
};
use std::time::Duration;

const WM_CLIPBOARDUPDATE_MESSAGE: u32 = 0x031D;
const HWND_MESSAGE_PARENT: HWND = -3;
/// A single copy can emit several clipboard updates while formats are written.
/// Let the clipboard settle, then capture once.
const CLIPBOARD_SETTLE_MS: u64 = 140;

pub fn spawn(app: AppHandle) {
    let thread = std::thread::Builder::new()
        .name("clipcatch-clipboard".to_string())
        .spawn(move || unsafe {
            let class_name = to_wide("ClipCatchClipboardListener");
            let window_name = to_wide("ClipCatchClipboardListener");
            let instance = GetModuleHandleW(std::ptr::null());

            let window_class = WNDCLASSW {
                style: 0,
                lpfnWndProc: Some(window_proc),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: instance,
                hIcon: 0,
                hCursor: 0,
                hbrBackground: 0,
                lpszMenuName: std::ptr::null(),
                lpszClassName: class_name.as_ptr(),
            };
            if RegisterClassW(&window_class) == 0 {
                eprintln!("[ClipCatch] Could not register the clipboard listener window class.");
                return;
            }

            let hwnd = CreateWindowExW(
                0,
                class_name.as_ptr(),
                window_name.as_ptr(),
                0,
                0,
                0,
                0,
                0,
                HWND_MESSAGE_PARENT,
                0,
                instance,
                std::ptr::null_mut::<c_void>(),
            );
            if hwnd == 0 {
                eprintln!("[ClipCatch] Could not create the clipboard listener window.");
                return;
            }
            if AddClipboardFormatListener(hwnd) == 0 {
                eprintln!("[ClipCatch] Windows refused the clipboard format listener.");
                return;
            }

            let mut message: MSG = std::mem::zeroed();
            while GetMessageW(&mut message, 0, 0, 0) > 0 {
                if message.message == WM_CLIPBOARDUPDATE_MESSAGE {
                    // Wait for all formats to be written, then discard the extra
                    // update messages that belong to the same copy operation.
                    std::thread::sleep(Duration::from_millis(CLIPBOARD_SETTLE_MS));
                    let mut pending: MSG = std::mem::zeroed();
                    while PeekMessageW(
                        &mut pending,
                        hwnd,
                        WM_CLIPBOARDUPDATE_MESSAGE,
                        WM_CLIPBOARDUPDATE_MESSAGE,
                        PM_REMOVE,
                    ) != 0
                    {}
                    capture::handle_update(&app);
                    continue;
                }
                let _ = TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        });

    if let Err(err) = thread {
        eprintln!("[ClipCatch] Could not start the clipboard listener thread: {err}");
    }
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    DefWindowProcW(hwnd, message, wparam, lparam)
}

fn to_wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

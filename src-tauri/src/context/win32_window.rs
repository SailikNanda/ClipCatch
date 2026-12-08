#![cfg(windows)]

use std::path::Path;
use windows_sys::Win32::Foundation::{CloseHandle, POINT};
use windows_sys::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsWindow, SetForegroundWindow,
};

#[derive(Debug, Clone, Default)]
pub struct ForegroundContext {
    pub app: Option<String>,
    pub window: Option<String>,
}

pub fn capture_source() -> ForegroundContext {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd == 0 {
            return ForegroundContext::default();
        }
        let window = read_window_title(hwnd);
        let app = read_process_name(hwnd);
        ForegroundContext { app, window }
    }
}

/// Resolves the executable behind an arbitrary window handle. The clipboard
/// listener uses this with the clipboard owner so process exclusions follow the
/// app that actually put the data on the clipboard.
pub fn process_name_for_window(hwnd: isize) -> Option<String> {
    unsafe { read_process_name(hwnd) }
}

pub fn foreground_hwnd() -> isize {
    unsafe { GetForegroundWindow() }
}

pub fn focus_window(hwnd: isize) -> bool {
    if hwnd == 0 {
        return false;
    }
    unsafe { IsWindow(hwnd) != 0 && SetForegroundWindow(hwnd) != 0 }
}

pub fn is_foreground(hwnd: isize) -> bool {
    hwnd != 0 && unsafe { GetForegroundWindow() == hwnd }
}

pub fn cursor_work_area() -> Option<(i32, i32, i32, i32)> {
    unsafe {
        let mut point = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut point) == 0 {
            return None;
        }
        let monitor = MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST);
        if monitor == 0 {
            return None;
        }
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            rcMonitor: windows_sys::Win32::Foundation::RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            rcWork: windows_sys::Win32::Foundation::RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            dwFlags: 0,
        };
        if GetMonitorInfoW(monitor, &mut info) == 0 {
            return None;
        }
        Some((
            info.rcWork.left,
            info.rcWork.top,
            info.rcWork.right - info.rcWork.left,
            info.rcWork.bottom - info.rcWork.top,
        ))
    }
}

unsafe fn read_window_title(hwnd: isize) -> Option<String> {
    let length = GetWindowTextLengthW(hwnd);
    if length <= 0 {
        return None;
    }
    let mut buffer = vec![0u16; (length as usize) + 1];
    let copied = GetWindowTextW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32);
    if copied <= 0 {
        return None;
    }
    let value = String::from_utf16_lossy(&buffer[..copied as usize]);
    let value = value.trim().to_string();
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

unsafe fn read_process_name(hwnd: isize) -> Option<String> {
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == 0 {
        return None;
    }
    let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
    if process == 0 {
        return None;
    }
    let mut buffer = vec![0u16; 1024];
    let mut size = buffer.len() as u32;
    let ok = QueryFullProcessImageNameW(process, 0, buffer.as_mut_ptr(), &mut size);
    CloseHandle(process);
    if ok == 0 || size == 0 {
        return None;
    }
    let path = String::from_utf16_lossy(&buffer[..size as usize]);
    Path::new(&path)
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
}

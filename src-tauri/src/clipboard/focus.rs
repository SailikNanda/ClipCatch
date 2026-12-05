#![cfg(windows)]

use crate::context::win32_window;

pub fn send_ctrl_v() {
    unsafe {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_CONTROL, VK_V,
        };

        let mut inputs: [INPUT; 4] = std::mem::zeroed();
        let sequence = [
            (VK_CONTROL, 0u32),
            (VK_V, 0u32),
            (VK_V, KEYEVENTF_KEYUP),
            (VK_CONTROL, KEYEVENTF_KEYUP),
        ];
        for (index, (key, flags)) in sequence.iter().enumerate() {
            inputs[index].r#type = INPUT_KEYBOARD;
            inputs[index].Anonymous.ki = KEYBDINPUT {
                wVk: *key,
                wScan: 0,
                dwFlags: *flags,
                time: 0,
                dwExtraInfo: 0,
            };
        }
        SendInput(
            inputs.len() as u32,
            inputs.as_ptr(),
            std::mem::size_of::<INPUT>() as i32,
        );
    }
}

/// Restores focus to the app that was active before the overlay opened, then
/// dispatches Ctrl+V. The clipboard must already contain the selected clip.
///
/// Returns `false` without sending any keystrokes when Windows refuses the
/// focus change. Sending Ctrl+V to an unknown foreground window could paste a
/// secret into the wrong application.
pub fn paste_into_previous_window(target_hwnd: isize) -> bool {
    if target_hwnd == 0 {
        return false;
    }
    std::thread::sleep(std::time::Duration::from_millis(90));
    if !win32_window::focus_window(target_hwnd) {
        return false;
    }
    std::thread::sleep(std::time::Duration::from_millis(70));
    if !win32_window::is_foreground(target_hwnd) {
        return false;
    }
    send_ctrl_v();
    true
}

#[allow(dead_code)]
fn _unused(_: fn(&str) -> Result<(), String>) {}

Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class PasteE2E {
    [DllImport("user32.dll")] public static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

function Describe([IntPtr]$handle) {
    $text = New-Object System.Text.StringBuilder 256
    [void][PasteE2E]::GetWindowText($handle, $text, 256)
    return "$handle | $($text.ToString())"
}

function Send-Vk([int]$vk, [int]$hold = 40) {
    [PasteE2E]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds $hold
    [PasteE2E]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds $hold
}

function Send-AltV {
    [PasteE2E]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [PasteE2E]::keybd_event(0x56, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [PasteE2E]::keybd_event(0x56, 0, 2, [UIntPtr]::Zero)
    [PasteE2E]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
}

$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$file = Join-Path $PSScriptRoot "paste-target-$stamp.txt"
Set-Content -Path $file -Value "ClipCatch paste target $stamp" -Encoding UTF8
$notepad = Start-Process notepad.exe -ArgumentList "`"$file`"" -PassThru
$deadline = (Get-Date).AddSeconds(15)
do { Start-Sleep -Milliseconds 250; $notepad.Refresh() } while (-not $notepad.MainWindowHandle -and (Get-Date) -lt $deadline)
if (-not $notepad.MainWindowHandle) { "NOTEPAD_NOT_FOUND"; exit 1 }

# Bring Notepad forward with real mouse input; SetForegroundWindow is blocked by the foreground lock.
[void][PasteE2E]::ShowWindow($notepad.MainWindowHandle, 9)
[void][PasteE2E]::SetWindowPos($notepad.MainWindowHandle, [IntPtr](-1), 40, 40, 900, 600, 0x0040)
Start-Sleep -Milliseconds 400
[void][PasteE2E]::SetCursorPos(300, 300)
Start-Sleep -Milliseconds 100
[PasteE2E]::mouse_event(0x02, 0, 0, 0, [UIntPtr]::Zero)
[PasteE2E]::mouse_event(0x04, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 500
"AFTER_CLICK=" + (Describe ([PasteE2E]::GetForegroundWindow()))

Send-AltV
Start-Sleep -Milliseconds 900
"AFTER_HOTKEY=" + (Describe ([PasteE2E]::GetForegroundWindow()))

# Type "debounce" into the overlay search field.
foreach ($vk in 0x44, 0x45, 0x42, 0x4F, 0x55, 0x4E, 0x43, 0x45) { Send-Vk $vk 30 }
Start-Sleep -Milliseconds 700
"AFTER_TYPE=" + (Describe ([PasteE2E]::GetForegroundWindow()))

# Paste the top result into Notepad.
Send-Vk 0x0D 40
Start-Sleep -Milliseconds 1600
"AFTER_ENTER=" + (Describe ([PasteE2E]::GetForegroundWindow()))

# Save the Notepad file and close it.
[PasteE2E]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 50
[PasteE2E]::keybd_event(0x53, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 50
[PasteE2E]::keybd_event(0x53, 0, 2, [UIntPtr]::Zero)
[PasteE2E]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 900
[void][PasteE2E]::PostMessage($notepad.MainWindowHandle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
Start-Sleep -Milliseconds 500

"FILE_CONTENT_START"
Get-Content -Path $file -Raw
"FILE_CONTENT_END"

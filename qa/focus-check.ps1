Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class FocusCheck {
    [DllImport("user32.dll")] public static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string className, string windowName);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
}
"@

function Describe([IntPtr]$handle) {
    $text = New-Object System.Text.StringBuilder 256
    [void][FocusCheck]::GetWindowText($handle, $text, 256)
    return "$handle | $($text.ToString())"
}

$file = Join-Path $PSScriptRoot "paste-target.txt"
$notepad = Start-Process notepad.exe -ArgumentList "`"$file`"" -PassThru
$deadline = (Get-Date).AddSeconds(15)
do { Start-Sleep -Milliseconds 250; $notepad.Refresh() } while (-not $notepad.MainWindowHandle -and (Get-Date) -lt $deadline)
[void][FocusCheck]::SetForegroundWindow($notepad.MainWindowHandle)
Start-Sleep -Milliseconds 600
"BEFORE=" + (Describe ([FocusCheck]::GetForegroundWindow()))

[FocusCheck]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[FocusCheck]::keybd_event(0x56, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[FocusCheck]::keybd_event(0x56, 0, 2, [UIntPtr]::Zero)
[FocusCheck]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 900

"AFTER=" + (Describe ([FocusCheck]::GetForegroundWindow()))
$overlay = [FocusCheck]::FindWindow($null, "ClipCatch Quick Access")
"OVERLAY_HANDLE=$overlay VISIBLE=$([FocusCheck]::IsWindowVisible($overlay))"
Start-Sleep -Milliseconds 600
"AFTER_1_5S=" + (Describe ([FocusCheck]::GetForegroundWindow()))

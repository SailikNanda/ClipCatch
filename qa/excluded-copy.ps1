Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class ClipVaultExclusionTest {
    [DllImport("user32.dll", SetLastError = true)] static extern bool OpenClipboard(IntPtr hWndNewOwner);
    [DllImport("user32.dll")] static extern bool CloseClipboard();
    [DllImport("user32.dll")] static extern bool EmptyClipboard();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint RegisterClipboardFormat(string name);
    [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint format, IntPtr handle);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint flags, UIntPtr bytes);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr handle);
    [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr handle);

    public static void SetExcludedText(string text) {
        bool opened = false;
        for (int attempt = 0; attempt < 10 && !opened; attempt++) {
            opened = OpenClipboard(IntPtr.Zero);
            if (!opened) System.Threading.Thread.Sleep(100);
        }
        if (!opened) throw new Exception("Could not open the clipboard.");
        try {
            EmptyClipboard();
            IntPtr textHandle = GlobalAlloc(0x42, (UIntPtr)((text.Length + 1) * 2));
            IntPtr textPtr = GlobalLock(textHandle);
            Marshal.Copy(text.ToCharArray(), 0, textPtr, text.Length);
            Marshal.WriteInt16(textPtr, text.Length * 2, 0);
            GlobalUnlock(textHandle);
            SetClipboardData(13, textHandle);

            uint marker = RegisterClipboardFormat("ExcludeClipboardContentFromMonitorProcessing");
            IntPtr markerHandle = GlobalAlloc(0x42, (UIntPtr)4);
            IntPtr markerPtr = GlobalLock(markerHandle);
            Marshal.WriteInt32(markerPtr, 0);
            GlobalUnlock(markerHandle);
            SetClipboardData(marker, markerHandle);
        } finally {
            CloseClipboard();
        }
    }
}
"@
$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
[ClipVaultExclusionTest]::SetExcludedText("ClipVault excluded content marker $stamp")
Start-Sleep -Milliseconds 1000
"EXCLUDED_TOKEN=$stamp"

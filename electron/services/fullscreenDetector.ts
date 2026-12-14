import { execFile } from 'child_process';
import { screen } from 'electron';

const PS_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinCheck {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$h = [WinCheck]::GetForegroundWindow()
if ($h -eq [IntPtr]::Zero) { Write-Output "0"; exit }
$sb = New-Object System.Text.StringBuilder 256
[void][WinCheck]::GetClassName($h, $sb, 256)
$cls = $sb.ToString()
if ($cls -eq "Progman" -or $cls -eq "WorkerW" -or $cls -eq "Shell_TrayWnd" -or $cls -eq "Windows.UI.Core.CoreWindow") { Write-Output "0"; exit }
$r = New-Object WinCheck+RECT
if ([WinCheck]::GetWindowRect($h, [ref]$r)) {
  Write-Output "$($r.Left),$($r.Top),$($r.Right),$($r.Bottom)"
} else {
  Write-Output "0"
}
`;

export async function isFullscreenAppActive(): Promise<boolean> {
  if (process.platform !== 'win32') return false;

  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', PS_SCRIPT],
      { timeout: 900, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(false);
          return;
        }
        const trimmed = stdout.trim();
        if (trimmed === '0' || !trimmed.includes(',')) {
          resolve(false);
          return;
        }

        const parts = trimmed.split(',').map((n) => parseInt(n, 10));
        if (parts.length !== 4 || parts.some(Number.isNaN)) {
          resolve(false);
          return;
        }

        const [left, top, right, bottom] = parts;
        const width = right - left;
        const height = bottom - top;

        const displays = screen.getAllDisplays();
        for (const disp of displays) {
          const b = disp.bounds;
          // Check if foreground window covers entire display bounds (accounting for scaleFactor)
          const wPhysical = b.width * disp.scaleFactor;
          const hPhysical = b.height * disp.scaleFactor;
          const coversLogical =
            left <= b.x + 2 &&
            top <= b.y + 2 &&
            width >= b.width - 2 &&
            height >= b.height - 2;
          const coversPhysical =
            width >= wPhysical - 4 &&
            height >= hPhysical - 4;
          if (coversLogical || coversPhysical) {
            resolve(true);
            return;
          }
        }
        resolve(false);
      }
    );
  });
}

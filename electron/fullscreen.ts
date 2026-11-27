import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { screen } from 'electron';

const PS_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinFg {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
}
"@
while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    $hwnd = [WinFg]::GetForegroundWindow()
    if ($hwnd -eq [IntPtr]::Zero) { Write-Output "0"; continue }
    $pidOut = 0
    [void][WinFg]::GetWindowThreadProcessId($hwnd, [ref]$pidOut)
    $sb = New-Object System.Text.StringBuilder 256
    [void][WinFg]::GetClassName($hwnd, $sb, 256)
    $cls = $sb.ToString()
    if ($cls -eq "Progman" -or $cls -eq "WorkerW" -or $cls -eq "Shell_TrayWnd") { Write-Output "0"; continue }
    $r = New-Object WinFg+RECT
    [void][WinFg]::GetWindowRect($hwnd, [ref]$r)
    Write-Output "$pidOut|$($r.Left)|$($r.Top)|$($r.Right)|$($r.Bottom)"
  } catch {
    Write-Output "0"
  }
}
`;

export class FullscreenDetector {
  private proc: ChildProcessByStdio<Writable, Readable, null> | null = null;
  private pendingResolve: ((val: string) => void) | null = null;
  private buffer = '';
  private lastCheckAt = 0;
  private lastResult = false;

  private ensureStarted(): void {
    if (process.platform !== 'win32' || this.proc) return;
    const encoded = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk: string) => {
      this.buffer += chunk;
      const idx = this.buffer.indexOf('\n');
      if (idx !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        const res = this.pendingResolve;
        this.pendingResolve = null;
        if (res) res(line);
      }
    });
    this.proc.on('exit', () => {
      this.proc = null;
      if (this.pendingResolve) {
        const res = this.pendingResolve;
        this.pendingResolve = null;
        res('0');
      }
    });
  }

  async isFullscreenOverDisplay(displayBounds: { x: number; y: number; width: number; height: number }): Promise<boolean> {
    if (process.platform !== 'win32') return false;
    const now = Date.now();
    if (now - this.lastCheckAt < 2500) {
      return this.lastResult;
    }
    this.lastCheckAt = now;

    this.ensureStarted();
    if (!this.proc || this.pendingResolve) return this.lastResult;

    const line = await new Promise<string>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingResolve === resolve) {
          this.pendingResolve = null;
          resolve('0');
        }
      }, 600);
      this.pendingResolve = (val: string) => {
        clearTimeout(timer);
        resolve(val);
      };
      try {
        this.proc?.stdin.write('?\n');
      } catch {
        clearTimeout(timer);
        this.pendingResolve = null;
        resolve('0');
      }
    });

    if (!line || line === '0') {
      this.lastResult = false;
      return false;
    }

    const [pidStr, leftStr, topStr, rightStr, bottomStr] = line.split('|');
    const fgPid = Number(pidStr);
    if (fgPid === process.pid) {
      this.lastResult = false;
      return false;
    }

    const left = Number(leftStr);
    const top = Number(topStr);
    const right = Number(rightStr);
    const bottom = Number(bottomStr);
    const scale = screen.getPrimaryDisplay().scaleFactor || 1;
    const tol = Math.round(6 * scale);

    // Compare against physical bounds (bounds * scaleFactor) or DIP bounds
    const b = displayBounds;
    const coversDip =
      left <= b.x + 4 && top <= b.y + 4 && right >= b.x + b.width - 4 && bottom >= b.y + b.height - 4;
    const coversPhys =
      left <= b.x * scale + tol &&
      top <= b.y * scale + tol &&
      right >= (b.x + b.width) * scale - tol &&
      bottom >= (b.y + b.height) * scale - tol;

    this.lastResult = coversDip || coversPhys;
    return this.lastResult;
  }

  dispose(): void {
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
  }
}

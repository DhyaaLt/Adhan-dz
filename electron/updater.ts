/**
 * electron/updater.ts
 *
 * Thin wrapper around electron-updater.
 *
 * Rules enforced here:
 *  - In dev mode (no packaged build) → only logs, no network calls.
 *  - Offline / network errors → silent, friendly log.
 *  - Never interrupts the adhan or adhkar notch: the caller defers
 *    showing UI until the notch is hidden.
 *  - Settings can disable auto-checks (autoUpdateEnabled flag).
 *  - After an update installs, we write a flag so the main window
 *    can show a "What's new" card once.
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import fs from 'node:fs';
import path from 'node:path';

// ── State ────────────────────────────────────────────────────────────────────

type UpdaterState =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'available'; info: UpdateInfo }
  | { phase: 'downloading'; percent: number; info: UpdateInfo }
  | { phase: 'ready'; info: UpdateInfo }   // downloaded, will install on quit
  | { phase: 'error'; message: string }
  | { phase: 'up_to_date' };

let state: UpdaterState = { phase: 'idle' };
let mainWin: BrowserWindow | null = null;
let isNotchActive = false;        // set by main.ts when adhan/adhkar notch is visible
let pendingUiPush = false;        // push deferred while notch is active
let checkInterval: ReturnType<typeof setInterval> | null = null;

/** Call this from main.ts to inject the reference to the main window. */
export function setMainWindowRef(win: BrowserWindow): void {
  mainWin = win;
}

/** Call this from main.ts whenever the notch visibility changes. */
export function setNotchActive(active: boolean): void {
  const wasActive = isNotchActive;
  isNotchActive = active;
  // If notch just closed and we had deferred UI, push it now.
  if (wasActive && !active && pendingUiPush) {
    pendingUiPush = false;
    pushState();
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function log(msg: string): void {
  // eslint-disable-next-line no-console
  console.log(`[updater] ${msg}`);
}

function setState(next: UpdaterState): void {
  state = next;
  if (isNotchActive) {
    // Defer push — only relevant for 'available', 'ready', or 'error'.
    if (next.phase === 'available' || next.phase === 'ready' || next.phase === 'error') {
      pendingUiPush = true;
    }
    return;
  }
  pushState();
}

function pushState(): void {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('updater:state', state);
  }
}

/** Returns the path of the "what's new shown" flag file. */
function whatsNewFlagPath(version: string): string {
  return path.join(app.getPath('userData'), `whats-new-shown-${version}`);
}

/** Marks the flag so the UI won't show the card again. */
export function markWhatsNewShown(version: string): void {
  try {
    fs.writeFileSync(whatsNewFlagPath(version), '1', 'utf8');
  } catch { /* ignore */ }
}

/** True if the "what's new" card should be shown after update. */
export function shouldShowWhatsNew(version: string): boolean {
  const flag = path.join(app.getPath('userData'), `update-installed-${version}`);
  if (!fs.existsSync(flag)) return false;
  if (fs.existsSync(whatsNewFlagPath(version))) return false;
  return true;
}

// ── Setup ────────────────────────────────────────────────────────────────────

export function setupUpdater(options: { autoUpdateEnabled: boolean }): void {
  if (!app.isPackaged) {
    log('Dev mode — updater disabled (would run against GitHub releases).');
    return;
  }

  autoUpdater.autoDownload = false;        // we control download via IPC
  autoUpdater.autoInstallOnAppQuit = true; // install on next quit after download

  autoUpdater.on('checking-for-update', () => {
    log('Checking for update…');
    setState({ phase: 'checking' });
  });

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    log(`Update available: v${info.version}`);
    setState({ phase: 'available', info });
  });

  autoUpdater.on('update-not-available', () => {
    log('App is up to date.');
    setState({ phase: 'up_to_date' });
    // Reset to idle after 5 s so the UI doesn't stay stuck on "up to date"
    setTimeout(() => setState({ phase: 'idle' }), 5000);
  });

  autoUpdater.on('download-progress', (progress) => {
    const info = state.phase === 'downloading' || state.phase === 'available'
      ? (state as { info: UpdateInfo }).info
      : { version: '?', releaseNotes: '' } as unknown as UpdateInfo;
    setState({ phase: 'downloading', percent: progress.percent, info });
  });

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    log(`Update downloaded: v${info.version} — will install on quit.`);
    // Write flag so the UI can show "What's new" after restart.
    try {
      fs.writeFileSync(
        path.join(app.getPath('userData'), `update-installed-${info.version}`),
        '1',
        'utf8',
      );
    } catch { /* ignore */ }
    setState({ phase: 'ready', info });
  });

  autoUpdater.on('error', (err: Error) => {
    log(`Update error: ${err.message}`);
    setState({ phase: 'error', message: err.message });
    // Auto-clear error after 10 s — fail silently
    setTimeout(() => setState({ phase: 'idle' }), 10_000);
  });

  // ── IPC handlers ──────────────────────────────────────────────────────────

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) return;
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      log(`Manual check error: ${(e as Error).message}`);
      setState({ phase: 'error', message: (e as Error).message });
      setTimeout(() => setState({ phase: 'idle' }), 10_000);
    }
  });

  ipcMain.handle('updater:download', async () => {
    try {
      await autoUpdater.downloadUpdate();
    } catch (e) {
      log(`Download error: ${(e as Error).message}`);
      setState({ phase: 'error', message: (e as Error).message });
      setTimeout(() => setState({ phase: 'idle' }), 10_000);
    }
  });

  ipcMain.handle('updater:quit-and-install', () => {
    autoUpdater.quitAndInstall(false, true);
  });

  ipcMain.handle('updater:get-state', () => state);

  ipcMain.handle('updater:whats-new-dismiss', (_e, version: string) => {
    markWhatsNewShown(version);
  });

  ipcMain.handle('updater:should-show-whats-new', (_e, version: string) => {
    return shouldShowWhatsNew(version);
  });

  // ── Automatic checks ─────────────────────────────────────────────────────

  if (options.autoUpdateEnabled) {
    // First check: 30 s after startup
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch((e: Error) => {
        log(`Auto-check error: ${e.message}`);
      });
    }, 30_000);

    // Subsequent checks: every 12 h
    checkInterval = setInterval(
      () => {
        void autoUpdater.checkForUpdates().catch((e: Error) => {
          log(`Scheduled check error: ${e.message}`);
        });
      },
      12 * 60 * 60 * 1000,
    );
  }
}

export function stopUpdater(): void {
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
}

/** Push current state to the renderer (called after main window is ready). */
export function pushUpdaterState(): void {
  pushState();
}

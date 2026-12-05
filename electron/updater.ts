/**
 * electron/updater.ts
 *
 * Thin wrapper around electron-updater with strict TypeScript alignment
 * against src/shared/types.ts#UpdaterState.
 * Disables external self-update checks automatically for Microsoft Store (APPX/MSIX) builds.
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import fs from 'node:fs';
import path from 'node:path';
import type { UpdaterState } from '../src/shared/types';

let state: UpdaterState = { phase: 'idle' };
let activeInfo: UpdateInfo | null = null;
let mainWin: BrowserWindow | null = null;
let isNotchActive = false;
let pendingUiPush = false;
let checkInterval: ReturnType<typeof setInterval> | null = null;

export function setMainWindowRef(win: BrowserWindow): void {
  mainWin = win;
}

export function setNotchActive(active: boolean): void {
  const wasActive = isNotchActive;
  isNotchActive = active;
  if (wasActive && !active && pendingUiPush) {
    pendingUiPush = false;
    pushState();
  }
}

function log(msg: string): void {
  // eslint-disable-next-line no-console
  console.log(`[updater] ${msg}`);
}

function normalizeReleaseNotes(notes: UpdateInfo['releaseNotes']): string {
  if (!notes) return '';
  if (typeof notes === 'string') return notes;
  if (Array.isArray(notes)) {
    return notes.map((entry) => entry.note ?? '').filter(Boolean).join('\n');
  }
  return '';
}

function setState(next: UpdaterState): void {
  state = next;
  if (isNotchActive) {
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

function whatsNewFlagPath(version: string): string {
  return path.join(app.getPath('userData'), `whats-new-shown-${version}`);
}

export function markWhatsNewShown(version: string): void {
  try {
    fs.writeFileSync(whatsNewFlagPath(version), '1', 'utf8');
  } catch {
    // ignore
  }
}

export function shouldShowWhatsNew(version: string): boolean {
  const flag = path.join(app.getPath('userData'), `update-installed-${version}`);
  if (!fs.existsSync(flag)) return false;
  if (fs.existsSync(whatsNewFlagPath(version))) return false;
  return true;
}

export function setupUpdater(options: { autoUpdateEnabled: boolean }): void {
  const isMicrosoftStore = Boolean((process as NodeJS.Process & { windowsStore?: boolean }).windowsStore);

  if (!app.isPackaged || isMicrosoftStore) {
    log(
      isMicrosoftStore
        ? 'Microsoft Store runtime detected — updates managed by Microsoft Store.'
        : 'Development mode — auto-updater checks disabled.',
    );
    ipcMain.handle('updater:check', () => {
      if (isMicrosoftStore) {
        setState({ phase: 'up_to_date' });
        setTimeout(() => setState({ phase: 'idle' }), 4000);
      }
      return undefined;
    });
    ipcMain.handle('updater:download', () => undefined);
    ipcMain.handle('updater:quit-and-install', () => undefined);
    ipcMain.handle('updater:get-state', () => state);
    ipcMain.handle('updater:whats-new-dismiss', (_e, version: string) => {
      markWhatsNewShown(version);
    });
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    log('Checking for updates...');
    setState({ phase: 'checking' });
  });

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    log(`Update available: v${info.version}`);
    activeInfo = info;
    setState({
      phase: 'available',
      version: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
    });
  });

  autoUpdater.on('update-not-available', () => {
    log('Application is up to date.');
    setState({ phase: 'up_to_date' });
    setTimeout(() => setState({ phase: 'idle' }), 5000);
  });

  autoUpdater.on('download-progress', (progress) => {
    setState({
      phase: 'downloading',
      percent: progress.percent,
      version: activeInfo?.version ?? 'latest',
      releaseNotes: normalizeReleaseNotes(activeInfo?.releaseNotes),
    });
  });

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    log(`Update downloaded: v${info.version} — will install on quit.`);
    activeInfo = info;
    try {
      fs.writeFileSync(
        path.join(app.getPath('userData'), `update-installed-${info.version}`),
        '1',
        'utf8',
      );
    } catch {
      // ignore
    }
    setState({
      phase: 'ready',
      version: info.version,
      releaseNotes: normalizeReleaseNotes(activeInfo?.releaseNotes),
    });
  });

  autoUpdater.on('error', (err: Error) => {
    log(`Update error: ${err.message}`);
    setState({ phase: 'error', message: err.message });
    setTimeout(() => setState({ phase: 'idle' }), 10_000);
  });

  ipcMain.handle('updater:check', async () => {
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      const msg = (e as Error).message;
      log(`Manual update check error: ${msg}`);
      setState({ phase: 'error', message: msg });
      setTimeout(() => setState({ phase: 'idle' }), 10_000);
    }
  });

  ipcMain.handle('updater:download', async () => {
    try {
      await autoUpdater.downloadUpdate();
    } catch (e) {
      const msg = (e as Error).message;
      log(`Update download error: ${msg}`);
      setState({ phase: 'error', message: msg });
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

  if (options.autoUpdateEnabled) {
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch((e: Error) => {
        log(`Automatic update check error: ${e.message}`);
      });
    }, 30_000);

    checkInterval = setInterval(
      () => {
        void autoUpdater.checkForUpdates().catch((e: Error) => {
          log(`Scheduled update check error: ${e.message}`);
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

export function pushUpdaterState(): void {
  pushState();
}

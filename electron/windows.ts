import { BrowserWindow, screen } from 'electron';
import path from 'node:path';
import type { AppSettings, MonitorInfo } from '../src/shared/types';

export const ADHAN_NOTCH_WIDTH = 540;
export const ADHAN_NOTCH_HEIGHT = 310;

export const FLOATING_NOTCH_WIDTH = 400;
export const FLOATING_NOTCH_HEIGHT = 340;

export function getTargetDisplay(monitorId: number | null): Electron.Display {
  const displays = screen.getAllDisplays();
  if (monitorId !== null) {
    const match = displays.find((d) => d.id === monitorId);
    if (match) return match;
  }
  return screen.getPrimaryDisplay();
}

export function listMonitors(): MonitorInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => ({
    id: d.id,
    label: d.label || `Display ${idx + 1}`,
    isPrimary: d.id === primaryId,
    bounds: d.bounds,
    workArea: d.workArea,
    scaleFactor: d.scaleFactor,
  }));
}

export function getWindowUrl(entryHtml: string): { isDev: boolean; target: string } {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return { isDev: true, target: `${devUrl.replace(/\/$/, '')}/${entryHtml}` };
  }
  // dist-electron/electron/windows.js -> ../../dist/<entryHtml>
  return {
    isDev: false,
    target: path.resolve(__dirname, '..', '..', 'dist', entryHtml),
  };
}

export async function loadWindowEntry(win: BrowserWindow, entryHtml: string): Promise<void> {
  const { isDev, target } = getWindowUrl(entryHtml);
  if (isDev) {
    await win.loadURL(target);
  } else {
    await win.loadFile(target);
  }
}

export function createMainWindow(preloadPath: string, iconPath: string, showOnReady: boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 1140,
    height: 760,
    minWidth: 920,
    minHeight: 640,
    show: false,
    icon: iconPath,
    autoHideMenuBar: true,
    backgroundColor: '#09110e',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    if (showOnReady) {
      win.show();
    }
  });

  return win;
}

export function createAdhanNotchWindow(preloadPath: string, settings: AppSettings): BrowserWindow {
  const display = getTargetDisplay(settings.notches.monitorId);
  const x = display.bounds.x + Math.round((display.bounds.width - ADHAN_NOTCH_WIDTH) / 2);
  const y = display.bounds.y;

  const win = new BrowserWindow({
    width: ADHAN_NOTCH_WIDTH,
    height: ADHAN_NOTCH_HEIGHT,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  return win;
}

export function positionAdhanNotch(win: BrowserWindow, monitorId: number | null): void {
  if (win.isDestroyed()) return;
  const display = getTargetDisplay(monitorId);
  const x = display.bounds.x + Math.round((display.bounds.width - ADHAN_NOTCH_WIDTH) / 2);
  const y = display.bounds.y;
  win.setBounds({ x, y, width: ADHAN_NOTCH_WIDTH, height: ADHAN_NOTCH_HEIGHT });
}

export function createFloatingNotchWindow(preloadPath: string, settings: AppSettings): BrowserWindow {
  const pos = computeFloatingWindowPosition(settings);

  const win = new BrowserWindow({
    width: FLOATING_NOTCH_WIDTH,
    height: FLOATING_NOTCH_HEIGHT,
    x: pos.x,
    y: pos.y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  return win;
}

export function computeFloatingWindowPosition(settings: AppSettings): { x: number; y: number } {
  const display = getTargetDisplay(settings.notches.monitorId);
  const defaultX = display.bounds.x + Math.round((display.bounds.width - FLOATING_NOTCH_WIDTH) / 2);
  const defaultY = display.bounds.y;

  if (settings.notches.floating.mode === 'attached') {
    return { x: defaultX, y: defaultY };
  }

  const saved = settings.notches.floating.positionsByMonitor[String(display.id)];
  if (!saved) {
    return { x: defaultX, y: display.workArea.y + 12 };
  }

  // Clamp inside current display workArea
  const minX = display.workArea.x - 60;
  const maxX = display.workArea.x + display.workArea.width - FLOATING_NOTCH_WIDTH + 60;
  const minY = display.workArea.y;
  const maxY = display.workArea.y + display.workArea.height - 64;
  return {
    x: Math.max(minX, Math.min(maxX, saved.x)),
    y: Math.max(minY, Math.min(maxY, saved.y)),
  };
}

export function snapFloatingPosition(
  x: number,
  y: number,
  monitorId: number | null,
): { x: number; y: number } {
  const display = getTargetDisplay(monitorId);
  const wa = display.workArea;
  const snapThreshold = 20;

  // Visible pill is centered horizontally at top of the 400x340 transparent window
  const pillHalfOffset = Math.round((FLOATING_NOTCH_WIDTH - 230) / 2);
  const minX = wa.x - pillHalfOffset;
  const maxX = wa.x + wa.width - FLOATING_NOTCH_WIDTH + pillHalfOffset;
  const minY = display.bounds.y;
  const maxY = wa.y + wa.height - 56;

  let nx = Math.max(minX, Math.min(maxX, x));
  let ny = Math.max(minY, Math.min(maxY, y));

  if (Math.abs(nx - minX) <= snapThreshold) nx = minX;
  if (Math.abs(nx - maxX) <= snapThreshold) nx = maxX;
  if (Math.abs(ny - minY) <= snapThreshold) ny = minY;
  if (Math.abs(ny - maxY) <= snapThreshold) ny = maxY;

  // Snap to horizontal center if near center
  const centerX = display.bounds.x + Math.round((display.bounds.width - FLOATING_NOTCH_WIDTH) / 2);
  if (Math.abs(nx - centerX) <= snapThreshold) nx = centerX;

  return { x: Math.round(nx), y: Math.round(ny) };
}

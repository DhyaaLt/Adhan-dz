import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  powerMonitor,
  protocol,
  screen,
  session,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEVELOPER_NAME_AR, DEVELOPER_NAME_LAT, GITHUB_URL } from '../src/shared/constants';
import { DEFAULT_CITY } from '../src/shared/defaults';
import { PRAYER_LABELS, UI_STRINGS } from '../src/shared/i18n';
import { computeMonthlyTimetable, formatTimeAlgiers, getActiveCoordinates } from '../src/shared/prayer';
import { buildCityIndex, findNearestCity, searchCities, type IndexedCity } from '../src/shared/search';
import type {
  AdhanNotchState,
  AdhanVoice,
  AdhkarItem,
  AppSettings,
  City,
  GeoLocationResult,
  ObligatoryPrayerName,
} from '../src/shared/types';
import { FullscreenDetector } from './fullscreen';
import { PrayerScheduler } from './scheduler';
import { SettingsStore } from './store';
import {
  pushUpdaterState,
  setMainWindowRef,
  setNotchActive,
  setupUpdater,
  shouldShowWhatsNew,
  stopUpdater,
} from './updater';
import {
  computeFloatingWindowPosition,
  createAdhanNotchWindow,
  createFloatingNotchWindow,
  createMainWindow,
  FLOATING_NOTCH_HEIGHT,
  FLOATING_NOTCH_WIDTH,
  getTargetDisplay,
  listMonitors,
  loadWindowEntry,
  positionAdhanNotch,
  snapFloatingPosition,
} from './windows';

// Register custom scheme before app ready so media playback obeys strict CSP
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'adhan-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function resolveResource(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, ...segments);
  }
  return path.resolve(__dirname, '..', '..', ...segments);
}

let isQuitting = false;
let mainWindow: BrowserWindow | null = null;
let adhanNotchWindow: BrowserWindow | null = null;
let floatingNotchWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

let settingsStore: SettingsStore;
let scheduler: PrayerScheduler;
let fullscreenDetector: FullscreenDetector;

let allCities: City[] = [];
let cityIndex: IndexedCity[] = [];
let allAdhkar: AdhkarItem[] = [];
let currentNotchState: AdhanNotchState = { kind: 'hidden' };
let notchHideTimer: ReturnType<typeof setTimeout> | null = null;
let notchDismissTimeout: ReturnType<typeof setTimeout> | null = null;
let fullscreenPollTimer: ReturnType<typeof setInterval> | null = null;
let floatingExpanded = false;

function getCustomAudioDir(): string {
  const dir = path.join(app.getPath('userData'), 'custom-adhan');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getCustomManifestPath(): string {
  return path.join(getCustomAudioDir(), 'custom-manifest.json');
}

function loadVoices(): AdhanVoice[] {
  const builtInPath = resolveResource('assets', 'adhan', 'manifest.json');
  let builtIn: AdhanVoice[] = [];
  if (fs.existsSync(builtInPath)) {
    try {
      builtIn = JSON.parse(fs.readFileSync(builtInPath, 'utf8')) as AdhanVoice[];
    } catch {
      builtIn = [];
    }
  }
  const customPath = getCustomManifestPath();
  let custom: AdhanVoice[] = [];
  if (fs.existsSync(customPath)) {
    try {
      custom = JSON.parse(fs.readFileSync(customPath, 'utf8')) as AdhanVoice[];
    } catch {
      custom = [];
    }
  }
  return [...builtIn, ...custom];
}

function getActiveCity(settings: AppSettings): City {
  const found = allCities.find((c) => c.id === settings.location.cityId);
  return found ?? allCities[0] ?? DEFAULT_CITY;
}

function getCityLabel(settings: AppSettings, city: City): string {
  const lang = settings.general.language;
  if (settings.location.useCustomCoords) {
    return lang === 'ar' ? settings.location.customNameAr : settings.location.customNameLat;
  }
  return lang === 'ar' ? city.nameAr : city.nameLat;
}

function broadcastSettings(settings: AppSettings): void {
  const activeCity = getActiveCity(settings);
  const voices = loadVoices();
  const payload = { settings, activeCity, voices };
  for (const win of [mainWindow, adhanNotchWindow, floatingNotchWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('settings:changed', payload);
    }
  }
}

function setAdhanNotchState(next: AdhanNotchState): void {
  currentNotchState = next;
  // Notify updater so it can defer update-available UI
  setNotchActive(next.kind !== 'hidden');
  if (notchHideTimer) {
    clearTimeout(notchHideTimer);
    notchHideTimer = null;
  }
  if (notchDismissTimeout) {
    clearTimeout(notchDismissTimeout);
    notchDismissTimeout = null;
  }

  const isVisible = next.kind !== 'hidden';
  scheduler.setAdhanSuppression(isVisible);
  syncFloatingVisibility();

  if (adhanNotchWindow && !adhanNotchWindow.isDestroyed()) {
    if (isVisible) {
      const settings = settingsStore.getAll();
      positionAdhanNotch(adhanNotchWindow, settings.notches.monitorId);
      adhanNotchWindow.webContents.send('notch:state', next);
      if (!adhanNotchWindow.isVisible()) {
        adhanNotchWindow.showInactive();
      }
      adhanNotchWindow.setAlwaysOnTop(true, 'screen-saver');
    } else {
      adhanNotchWindow.webContents.send('notch:state', next);
      adhanNotchWindow.setIgnoreMouseEvents(true, { forward: true });
      notchHideTimer = setTimeout(() => {
        if (currentNotchState.kind === 'hidden' && adhanNotchWindow && !adhanNotchWindow.isDestroyed()) {
          adhanNotchWindow.hide();
        }
      }, 360);
    }
  }
}

async function shouldHideForFullscreen(settings: AppSettings): Promise<boolean> {
  if (!settings.notches.hideOverFullscreen) return false;
  const display = getTargetDisplay(settings.notches.monitorId);
  return fullscreenDetector.isFullscreenOverDisplay(display.bounds);
}

async function syncFloatingVisibility(): Promise<void> {
  if (!floatingNotchWindow || floatingNotchWindow.isDestroyed()) return;
  const settings = settingsStore.getAll();
  const f = settings.notches.floating;

  const hiddenTemporarily = f.hiddenUntilTimestamp !== null && Date.now() < f.hiddenUntilTimestamp;
  if (!f.enabled || hiddenTemporarily || currentNotchState.kind !== 'hidden') {
    if (floatingNotchWindow.isVisible()) {
      floatingNotchWindow.hide();
    }
    return;
  }

  if (await shouldHideForFullscreen(settings)) {
    if (floatingNotchWindow.isVisible()) {
      floatingNotchWindow.hide();
    }
    return;
  }

  if (!floatingNotchWindow.isVisible()) {
    const pos = computeFloatingWindowPosition(settings);
    floatingNotchWindow.setBounds({
      x: pos.x,
      y: pos.y,
      width: FLOATING_NOTCH_WIDTH,
      height: FLOATING_NOTCH_HEIGHT,
    });
    floatingNotchWindow.showInactive();
    floatingNotchWindow.setAlwaysOnTop(true, 'screen-saver');
  }
}

function showAdhanForPrayer(prayer: ObligatoryPrayerName, isFriday: boolean, prayerTimeIso: string): void {
  const settings = settingsStore.getAll();
  if (!settings.notches.adhanNotchEnabled) return;

  void (async () => {
    if (await shouldHideForFullscreen(settings)) return;

    const city = getActiveCity(settings);
    const voices = loadVoices();
    const targetVoiceId = prayer === 'fajr' ? settings.adhan.fajrVoiceId : settings.adhan.voiceId;
    let voice = voices.find((v) => v.id === targetVoiceId) ?? voices[0];

    if (settings.adhan.mode === 'beep') {
      voice = voices.find((v) => v.id === 'soft-beep') ?? voice;
    } else if (settings.adhan.mode === 'takbeer') {
      voice = voices.find((v) => v.id === 'takbeer-chime') ?? voice;
    }

    if (settings.adhan.iqamaEnabled) {
      scheduler.startIqamaCountdown(prayer, settings.adhan.iqamaMinutes[prayer]);
    }

    setAdhanNotchState({
      kind: 'adhan',
      prayer,
      isFriday,
      cityLabel: getCityLabel(settings, city),
      timeFormatted: formatTimeAlgiers(prayerTimeIso, settings.general.digitStyle),
      voice,
      mode: settings.adhan.mode,
      volume: settings.adhan.volume,
      fadeInSeconds: settings.adhan.fadeInSeconds,
      muted: false,
      iqamaMinutes: settings.adhan.iqamaEnabled ? settings.adhan.iqamaMinutes[prayer] : 0,
    });
  })();
}

function transitionToPostAdhanDua(prayer: ObligatoryPrayerName): void {
  const settings = settingsStore.getAll();
  const dua =
    allAdhkar.find((a) => a.category === 'after_adhan') ?? {
      id: 'after-adhan-fallback',
      category: 'after_adhan' as const,
      textAr:
        'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ',
      source: 'صحيح البخاري (614)',
      repetitions: 1,
    };

  const snap = scheduler.getSnapshot();
  const durationSec = Math.max(15, settings.adhan.duaDurationSeconds || 60);

  setAdhanNotchState({
    kind: 'dua',
    prayer,
    dua,
    durationSeconds: durationSec,
    iqamaMinutes: settings.adhan.iqamaEnabled ? settings.adhan.iqamaMinutes[prayer] : 0,
    iqamaRemainingMs: snap.countdown.iqamaActive?.remainingMs ?? null,
  });

  notchDismissTimeout = setTimeout(() => {
    if (currentNotchState.kind === 'dua') {
      setAdhanNotchState({ kind: 'hidden' });
    }
  }, durationSec * 1000);
}

function showAdhkarNotch(item: AdhkarItem): void {
  const settings = settingsStore.getAll();
  if (currentNotchState.kind === 'adhan' || currentNotchState.kind === 'dua') return;

  void (async () => {
    if (await shouldHideForFullscreen(settings)) return;
    const durationSec = Math.max(8, Math.min(30, settings.adhkar.displaySeconds || 15));
    setAdhanNotchState({
      kind: 'adhkar',
      item,
      durationSeconds: durationSec,
      playSoftSound: settings.adhkar.playSoftSound,
    });
    notchDismissTimeout = setTimeout(() => {
      if (currentNotchState.kind === 'adhkar') {
        setAdhanNotchState({ kind: 'hidden' });
      }
    }, durationSec * 1000);
  })();
}

function applyAutoLaunch(settings: AppSettings): void {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.general.autoStart,
      args: settings.general.startMinimized ? ['--minimized'] : [],
    });
  } catch {
    // ignore in unsigned/portable dev contexts if blocked
  }
}

function updateTrayMenu(settings: AppSettings): void {
  if (!tray) return;
  const lang = settings.general.language;
  const t = UI_STRINGS[lang];
  const snap = scheduler.getSnapshot();
  const nextLabel = `${PRAYER_LABELS[snap.countdown.nextPrayer][lang]} — ${formatTimeAlgiers(
    snap.countdown.nextPrayerTimeIso,
    settings.general.digitStyle,
  )}`;

  const menu = Menu.buildFromTemplate([
    { label: `${t.nextPrayer}: ${nextLabel}`, enabled: false },
    { type: 'separator' },
    {
      label: t.trayShow,
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: t.traySettings,
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('main:navigate', 'settings');
        }
      },
    },
    { type: 'separator' },
    {
      label: t.trayAbout,
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('main:navigate', 'settings:about');
        }
      },
    },
    { type: 'separator' },
    {
      label: t.trayQuit,
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`${t.appName} — ${nextLabel}`);
}

function importAudioFromLocalPath(sourcePath: string): AdhanVoice | null {
  const ext = path.extname(sourcePath).toLowerCase();
  if (!['.mp3', '.ogg', '.wav', '.oga', '.m4a'].includes(ext)) return null;
  if (!fs.existsSync(sourcePath)) return null;

  const customDir = getCustomAudioDir();
  const safeBase = path.basename(sourcePath, ext).replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '_');
  const id = `custom-${Date.now()}`;
  const destFile = `${id}${ext}`;
  fs.copyFileSync(sourcePath, path.join(customDir, destFile));

  const voice: AdhanVoice = {
    id,
    nameAr: safeBase,
    nameFr: safeBase,
    nameEn: safeBase,
    muezzin: 'Custom Import',
    file: destFile,
    isCustom: true,
    mode: 'full',
    license: 'User Imported',
  };

  const manifestPath = getCustomManifestPath();
  let existing: AdhanVoice[] = [];
  if (fs.existsSync(manifestPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
    } catch {
      existing = [];
    }
  }
  existing.push(voice);
  fs.writeFileSync(manifestPath, JSON.stringify(existing, null, 2), 'utf8');
  return voice;
}

function setupCsp(): void {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const csp = isDev
    ? "default-src 'self' http://localhost:5173 ws://localhost:5173; script-src 'self' 'unsafe-inline' http://localhost:5173; style-src 'self' 'unsafe-inline' http://localhost:5173; font-src 'self' data: http://localhost:5173; img-src 'self' data: http://localhost:5173; media-src 'self' adhan-media: blob: data:; connect-src 'self' http://localhost:5173 ws://localhost:5173;"
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; media-src 'self' adhan-media: blob: data:; connect-src 'self';";

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

function registerMediaProtocol(): void {
  protocol.handle('adhan-media', (request) => {
    const url = new URL(request.url);
    const scope = url.hostname; // 'builtin' or 'custom'
    const fileName = path.basename(decodeURIComponent(url.pathname));
    const baseDir = scope === 'custom' ? getCustomAudioDir() : resolveResource('assets', 'adhan');
    const resolved = path.join(baseDir, fileName);
    if (!resolved.startsWith(baseDir) || !fs.existsSync(resolved)) {
      return new Response('Not Found', { status: 404 });
    }
    return net.fetch(pathToFileURL(resolved).toString());
  });
}

function registerIpc(): void {
  ipcMain.handle('app:bootstrap', () => {
    const settings = settingsStore.getAll();
    const activeCity = getActiveCity(settings);
    const snap = scheduler.getSnapshot();
    return {
      settings,
      today: snap.today,
      tomorrow: snap.tomorrow,
      countdown: snap.countdown,
      monitors: listMonitors(),
      voices: loadVoices(),
      activeCity,
      notchState: currentNotchState,
      appVersion: app.getVersion(),
      developerAr: DEVELOPER_NAME_AR,
      developerLat: DEVELOPER_NAME_LAT,
      githubUrl: GITHUB_URL,
      shouldShowWhatsNew: shouldShowWhatsNew(app.getVersion()),
    };
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const prev = settingsStore.getAll();
    const next = settingsStore.update(patch);
    const activeCity = getActiveCity(next);

    scheduler.updateConfig(next, activeCity);
    applyAutoLaunch(next);

    if (
      prev.notches.monitorId !== next.notches.monitorId ||
      prev.notches.floating.mode !== next.notches.floating.mode
    ) {
      positionAdhanNotch(adhanNotchWindow!, next.notches.monitorId);
      if (floatingNotchWindow && !floatingNotchWindow.isDestroyed()) {
        const pos = computeFloatingWindowPosition(next);
        floatingNotchWindow.setBounds({
          x: pos.x,
          y: pos.y,
          width: FLOATING_NOTCH_WIDTH,
          height: FLOATING_NOTCH_HEIGHT,
        });
      }
    }

    syncFloatingVisibility();
    updateTrayMenu(next);
    broadcastSettings(next);
    return next;
  });

  ipcMain.handle('settings:reset', () => {
    const next = settingsStore.reset();
    const activeCity = getActiveCity(next);
    scheduler.updateConfig(next, activeCity);
    applyAutoLaunch(next);
    syncFloatingVisibility();
    updateTrayMenu(next);
    broadcastSettings(next);
    return next;
  });

  ipcMain.handle('cities:search', (_e, query: string, limit = 60) => {
    return searchCities(cityIndex, query, limit);
  });

  ipcMain.handle('cities:get', (_e, id: string) => {
    return allCities.find((c) => c.id === id) ?? null;
  });

  ipcMain.handle('cities:detect', async (): Promise<GeoLocationResult> => {
    try {
      const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        country_code?: string;
      };
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const nearest = findNearestCity(allCities, data.latitude, data.longitude);
        return {
          ok: true,
          city: nearest ?? DEFAULT_CITY,
          detectedLat: data.latitude,
          detectedLng: data.longitude,
          detectedLabel: data.city,
        };
      }
      throw new Error('Missing coordinates in geolocation response');
    } catch {
      return {
        ok: false,
        city: DEFAULT_CITY,
        error: 'Offline or geolocation unavailable — defaulted to Algiers',
      };
    }
  });

  ipcMain.handle('prayer:monthly', (_e, year: number, month: number) => {
    const settings = settingsStore.getAll();
    const city = getActiveCity(settings);
    const coords = getActiveCoordinates(settings, city);
    return computeMonthlyTimetable(year, month, coords, settings.calculation);
  });

  ipcMain.handle('adhkar:list', () => allAdhkar);

  ipcMain.handle('audio:import-dialog', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'ogg', 'wav', 'oga', 'm4a'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const voice = importAudioFromLocalPath(res.filePaths[0]);
    if (voice) broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:import-path', (_e, filePath: string) => {
    const voice = importAudioFromLocalPath(filePath);
    if (voice) broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:import-buffer', (_e, fileName: string, buffer: ArrayBuffer) => {
    const ext = path.extname(fileName).toLowerCase();
    if (!['.mp3', '.ogg', '.wav', '.oga', '.m4a'].includes(ext)) return null;
    const customDir = getCustomAudioDir();
    const safeBase = path.basename(fileName, ext).replace(/[^a-zA-Z0-9_\-\u0600-\u06FF ]/g, '_');
    const id = `custom-${Date.now()}`;
    const destFile = `${id}${ext}`;
    fs.writeFileSync(path.join(customDir, destFile), Buffer.from(buffer));

    const voice: AdhanVoice = {
      id,
      nameAr: safeBase,
      nameFr: safeBase,
      nameEn: safeBase,
      muezzin: 'Custom Import',
      file: destFile,
      isCustom: true,
      mode: 'full',
      license: 'User Imported',
    };
    const manifestPath = getCustomManifestPath();
    let existing: AdhanVoice[] = [];
    if (fs.existsSync(manifestPath)) {
      try {
        existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
      } catch {
        existing = [];
      }
    }
    existing.push(voice);
    fs.writeFileSync(manifestPath, JSON.stringify(existing, null, 2), 'utf8');
    broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:delete-custom', (_e, voiceId: string) => {
    const manifestPath = getCustomManifestPath();
    if (!fs.existsSync(manifestPath)) return loadVoices();
    const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
    const target = existing.find((v) => v.id === voiceId);
    if (target) {
      const p = path.join(getCustomAudioDir(), path.basename(target.file));
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    const filtered = existing.filter((v) => v.id !== voiceId);
    fs.writeFileSync(manifestPath, JSON.stringify(filtered, null, 2), 'utf8');
    broadcastSettings(settingsStore.getAll());
    return loadVoices();
  });

  ipcMain.handle('dev:preview-adhan', (_e, prayer?: ObligatoryPrayerName) => {
    const snap = scheduler.getSnapshot();
    const chosen: ObligatoryPrayerName =
      prayer ?? (snap.countdown.nextPrayer === 'sunrise' ? 'dhuhr' : snap.countdown.nextPrayer);
    showAdhanForPrayer(chosen, snap.today.hijri.isFriday, snap.today.times[chosen]);
  });

  ipcMain.handle('dev:simulate-adhan', (_e, seconds: number, prayer?: ObligatoryPrayerName) => {
    const delayMs = Math.max(1000, Math.round(seconds * 1000));
    const snap = scheduler.getSnapshot();
    const chosen: ObligatoryPrayerName =
      prayer ?? (snap.countdown.nextPrayer === 'sunrise' ? 'dhuhr' : snap.countdown.nextPrayer);
    setTimeout(() => {
      const currentSnap = scheduler.getSnapshot();
      showAdhanForPrayer(chosen, currentSnap.today.hijri.isFriday, new Date().toISOString());
    }, delayMs);
  });

  ipcMain.handle('dev:preview-adhkar', () => {
    const item = allAdhkar.find((a) => a.category !== 'after_adhan') ?? allAdhkar[0];
    if (item) showAdhkarNotch(item);
  });

  ipcMain.handle('notch:stop-adhan', () => {
    if (currentNotchState.kind === 'adhan') {
      transitionToPostAdhanDua(currentNotchState.prayer);
    } else {
      setAdhanNotchState({ kind: 'hidden' });
    }
  });

  ipcMain.handle('notch:toggle-mute', () => {
    if (currentNotchState.kind === 'adhan') {
      setAdhanNotchState({ ...currentNotchState, muted: !currentNotchState.muted });
    }
  });

  ipcMain.handle('notch:dismiss', () => {
    setAdhanNotchState({ kind: 'hidden' });
  });

  ipcMain.handle('notch:audio-ended', () => {
    if (currentNotchState.kind === 'adhan') {
      transitionToPostAdhanDua(currentNotchState.prayer);
    }
  });

  ipcMain.handle('window:set-ignore-mouse', (_e, windowKind: 'adhan' | 'floating', ignore: boolean) => {
    const win = windowKind === 'adhan' ? adhanNotchWindow : floatingNotchWindow;
    if (!win || win.isDestroyed()) return;
    if (windowKind === 'floating') {
      const settings = settingsStore.getAll();
      if (settings.notches.floating.clickThroughLock) {
        win.setIgnoreMouseEvents(true, { forward: true });
        return;
      }
    }
    win.setIgnoreMouseEvents(ignore, { forward: true });
  });

  ipcMain.handle('window:open-main', (_e, tab?: string) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    mainWindow.focus();
    if (tab) {
      mainWindow.webContents.send('main:navigate', tab);
    }
  });

  ipcMain.handle('floating:move', (_e, dx: number, dy: number, commitSnap: boolean) => {
    if (!floatingNotchWindow || floatingNotchWindow.isDestroyed()) return;
    const settings = settingsStore.getAll();
    if (settings.notches.floating.mode !== 'floating') return;
    const bounds = floatingNotchWindow.getBounds();
    let nx = bounds.x + Math.round(dx);
    let ny = bounds.y + Math.round(dy);

    if (commitSnap) {
      const snapped = snapFloatingPosition(nx, ny, settings.notches.monitorId);
      nx = snapped.x;
      ny = snapped.y;
      const display = getTargetDisplay(settings.notches.monitorId);
      const updated = settingsStore.update({
        notches: {
          ...settings.notches,
          floating: {
            ...settings.notches.floating,
            positionsByMonitor: {
              ...settings.notches.floating.positionsByMonitor,
              [String(display.id)]: { x: nx, y: ny },
            },
          },
        },
      });
      broadcastSettings(updated);
    }

    floatingNotchWindow.setBounds({
      x: nx,
      y: ny,
      width: FLOATING_NOTCH_WIDTH,
      height: FLOATING_NOTCH_HEIGHT,
    });
  });

  ipcMain.handle('floating:set-expanded', (_e, expanded: boolean) => {
    floatingExpanded = expanded;
  });

  ipcMain.handle('floating:context-menu', () => {
    if (!floatingNotchWindow || floatingNotchWindow.isDestroyed()) return;
    const settings = settingsStore.getAll();
    const t = UI_STRINGS[settings.general.language];
    const menu = Menu.buildFromTemplate([
      {
        label: t.ctxLock,
        type: 'checkbox',
        checked: settings.notches.floating.clickThroughLock,
        click: () => {
          const next = settingsStore.update({
            notches: {
              ...settings.notches,
              floating: {
                ...settings.notches.floating,
                clickThroughLock: !settings.notches.floating.clickThroughLock,
              },
            },
          });
          broadcastSettings(next);
        },
      },
      {
        label: t.ctxHide1h,
        click: () => {
          const next = settingsStore.update({
            notches: {
              ...settings.notches,
              floating: {
                ...settings.notches.floating,
                hiddenUntilTimestamp: Date.now() + 3600_000,
              },
            },
          });
          syncFloatingVisibility();
          broadcastSettings(next);
        },
      },
      { type: 'separator' },
      {
        label: t.ctxSettings,
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send('main:navigate', 'settings:notches');
          }
        },
      },
    ]);
    menu.popup({ window: floatingNotchWindow });
  });
}

async function bootstrap(): Promise<void> {
  setupCsp();
  registerMediaProtocol();

  settingsStore = new SettingsStore();
  fullscreenDetector = new FullscreenDetector();

  const citiesPath = resolveResource('data', 'cities.json');
  allCities = JSON.parse(fs.readFileSync(citiesPath, 'utf8')) as City[];
  cityIndex = buildCityIndex(allCities);

  const adhkarPath = resolveResource('data', 'adhkar.json');
  allAdhkar = JSON.parse(fs.readFileSync(adhkarPath, 'utf8')) as AdhkarItem[];

  const settings = settingsStore.getAll();
  const activeCity = getActiveCity(settings);

  scheduler = new PrayerScheduler(settings, activeCity, allAdhkar, {
    onTick: (state) => {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
        mainWindow.webContents.send('scheduler:tick', state);
      }
      if (floatingNotchWindow && !floatingNotchWindow.isDestroyed() && floatingNotchWindow.isVisible()) {
        floatingNotchWindow.webContents.send('scheduler:tick', state);
      }
      if (
        adhanNotchWindow &&
        !adhanNotchWindow.isDestroyed() &&
        currentNotchState.kind === 'dua' &&
        state.countdown.iqamaActive
      ) {
        adhanNotchWindow.webContents.send('scheduler:tick', state);
      }
    },
    onPreAdhan: (prayer, minutesRemaining, prayerTimeIso) => {
      const current = settingsStore.getAll();
      if (!current.notches.adhanNotchEnabled) return;
      void (async () => {
        if (await shouldHideForFullscreen(current)) return;
        const c = getActiveCity(current);
        setAdhanNotchState({
          kind: 'pre_adhan',
          prayer,
          minutesRemaining,
          cityLabel: getCityLabel(current, c),
          timeFormatted: formatTimeAlgiers(prayerTimeIso, current.general.digitStyle),
        });
        notchDismissTimeout = setTimeout(() => {
          if (currentNotchState.kind === 'pre_adhan') {
            setAdhanNotchState({ kind: 'hidden' });
          }
        }, 12_000);
      })();
    },
    onAdhan: (prayer, isFriday, prayerTimeIso) => {
      showAdhanForPrayer(prayer, isFriday, prayerTimeIso);
    },
    onAdhkarReminder: (item) => {
      showAdhkarNotch(item);
    },
    onRecompute: () => {
      updateTrayMenu(settingsStore.getAll());
    },
  });

  registerIpc();

  const preloadPath = path.join(__dirname, 'preload.js');
  const iconPath = resolveResource('assets', 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  const trayPath = resolveResource('assets', 'icons', 'tray.png');

  const startMinimized =
    process.argv.includes('--minimized') || settings.general.startMinimized;

  mainWindow = createMainWindow(preloadPath, iconPath, !startMinimized);
  adhanNotchWindow = createAdhanNotchWindow(preloadPath, settings);
  floatingNotchWindow = createFloatingNotchWindow(preloadPath, settings);

  mainWindow.on('close', (e) => {
    const cur = settingsStore.getAll();
    if (!isQuitting && cur.general.minimizeToTray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('scheduler:tick', scheduler.getSnapshot());
    }
  });

  await Promise.all([
    loadWindowEntry(mainWindow, 'index.html'),
    loadWindowEntry(adhanNotchWindow, 'adhan-notch.html'),
    loadWindowEntry(floatingNotchWindow, 'floating-notch.html'),
  ]);

  tray = new Tray(trayPath);
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  scheduler.start();
  updateTrayMenu(settings);
  applyAutoLaunch(settings);
  void syncFloatingVisibility();

  // Setup auto-updater after windows are ready
  setupUpdater({ autoUpdateEnabled: settings.general.autoUpdateEnabled ?? true });
  setMainWindowRef(mainWindow);
  // Push initial updater state once the renderer is ready
  mainWindow.webContents.once('did-finish-load', () => {
    pushUpdaterState();
    // "What's new" card: notify renderer
    if (shouldShowWhatsNew(app.getVersion())) {
      mainWindow?.webContents.send('updater:whats-new', app.getVersion());
    }
  });

  // Periodic fullscreen check only when floating notch is enabled
  fullscreenPollTimer = setInterval(() => {
    const cur = settingsStore.getAll();
    if (cur.notches.floating.enabled && !floatingExpanded) {
      void syncFloatingVisibility();
    }
  }, 4000);

  powerMonitor.on('resume', () => {
    scheduler.onSystemResume();
  });

  screen.on('display-metrics-changed', () => {
    const cur = settingsStore.getAll();
    if (adhanNotchWindow && !adhanNotchWindow.isDestroyed()) {
      positionAdhanNotch(adhanNotchWindow, cur.notches.monitorId);
    }
    if (floatingNotchWindow && !floatingNotchWindow.isDestroyed()) {
      const pos = computeFloatingWindowPosition(cur);
      floatingNotchWindow.setBounds({
        x: pos.x,
        y: pos.y,
        width: FLOATING_NOTCH_WIDTH,
        height: FLOATING_NOTCH_HEIGHT,
      });
    }
    broadcastSettings(cur);
  });
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    void bootstrap();
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (fullscreenPollTimer) clearInterval(fullscreenPollTimer);
  scheduler?.stop();
  fullscreenDetector?.dispose();
  stopUpdater();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

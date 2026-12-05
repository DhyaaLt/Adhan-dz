import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  Notification,
  powerMonitor,
  protocol,
  screen,
  session,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEVELOPER_NAME, GITHUB_URL, MUSHAF_DEFAULT_EXPORT_FILENAME } from '../src/shared/constants';
import { DEFAULT_CITY } from '../src/shared/defaults';
import { NOTIFICATION_MODE_LABELS, PRAYER_LABELS, UI_STRINGS } from '../src/shared/i18n';
import {
  computeMonthlyTimetable,
  formatTimeInZone,
  getActiveCoordinates,
  getActiveTimezone,
} from '../src/shared/prayer';
import type {
  AdhanNotchState,
  AdhkarItem,
  AppSettings,
  GeoLocationResult,
  IslamicBookBookmark,
  IstighfarStats,
  MushafPdfExportRequest,
  MushafPdfExportResult,
  ObligatoryPrayerName,
  PrayerNotificationMode,
} from '../src/shared/types';
import { FullscreenDetector } from './fullscreen';
import { PrayerScheduler } from './scheduler';
import { AudioLibraryService } from './services/audio-library';
import { CityDirectoryService } from './services/cities';
import { IslamicBooksService } from './services/islamic-books';
import { IstighfarService } from './services/istighfar';
import { MushafWarshService } from './services/mushaf-warsh';
import { QuranDownloadService } from './services/quran-downloads';
import { ScheduleCacheService } from './services/schedule-cache';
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

// Register custom scheme before app ready so bundled & imported audio obeys strict CSP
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
let cityService: CityDirectoryService;
let audioLibrary: AudioLibraryService;
let scheduleCache: ScheduleCacheService;
let quranDownloads: QuranDownloadService;
let mushafWarsh: MushafWarshService;
let islamicBooks: IslamicBooksService;
let istighfarService: IstighfarService;

let allAdhkar: AdhkarItem[] = [];
let currentNotchState: AdhanNotchState = { kind: 'hidden' };
let notchHideTimer: ReturnType<typeof setTimeout> | null = null;
let notchDismissTimeout: ReturnType<typeof setTimeout> | null = null;
let fullscreenPollTimer: ReturnType<typeof setInterval> | null = null;
let floatingExpanded = false;

function broadcastSettings(settings: AppSettings): void {
  const activeCity = cityService.getActiveCity(settings);
  const activeTimezone = getActiveTimezone(settings, activeCity);
  const voices = audioLibrary.listVoices();
  const payload = { settings, activeCity, activeTimezone, voices };
  for (const win of [mainWindow, adhanNotchWindow, floatingNotchWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('settings:changed', payload);
    }
  }
}

function showNativeDesktopToast(title: string, body: string): void {
  try {
    if (!Notification.isSupported()) return;
    const iconPath = resolveResource('assets', 'icons', 'icon.png');
    const toast = new Notification({
      title,
      body,
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      silent: true,
    });
    toast.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    toast.show();
  } catch {
    // ignore OS notification permission edge cases
  }
}

function setAdhanNotchState(next: AdhanNotchState): void {
  currentNotchState = next;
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
  void syncFloatingVisibility();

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

  updateTrayMenu(settingsStore.getAll());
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

function showAdhanForPrayer(
  prayer: ObligatoryPrayerName,
  isFriday: boolean,
  prayerTimeIso: string,
  notificationMode?: PrayerNotificationMode,
): void {
  const settings = settingsStore.getAll();
  const effectiveMode = notificationMode ?? settings.adhan.prayerModes[prayer] ?? 'full';
  if (effectiveMode === 'silent' || settings.general.quietMode) return;

  const city = cityService.getActiveCity(settings);
  const timezone = getActiveTimezone(settings, city);
  const cityLabel = cityService.getCityDisplayName(settings, city);
  const timeFormatted = formatTimeInZone(prayerTimeIso, timezone, settings.general.digitStyle, settings.general.timeFormat);
  const prayerTitle = isFriday && prayer === 'dhuhr' ? 'Jumu’ah' : PRAYER_LABELS[prayer];

  if (effectiveMode === 'notification' || settings.adhan.systemToastOnPrayer) {
    showNativeDesktopToast(
      `${prayerTitle} Prayer — ${timeFormatted}`,
      `${cityLabel} · ${NOTIFICATION_MODE_LABELS[effectiveMode]}`,
    );
  }

  if (!settings.notches.adhanNotchEnabled) return;

  void (async () => {
    if (await shouldHideForFullscreen(settings)) return;

    const voices = audioLibrary.listVoices();
    const targetVoiceId =
      effectiveMode === 'short'
        ? settings.adhan.shortVoiceId
        : prayer === 'fajr'
          ? settings.adhan.fajrVoiceId
          : settings.adhan.voiceId;

    let voice = voices.find((v) => v.id === targetVoiceId) ?? voices[0];
    if (effectiveMode === 'full') {
      if (settings.adhan.mode === 'beep') {
        voice = voices.find((v) => v.id === 'soft-beep') ?? voice;
      } else if (settings.adhan.mode === 'takbeer') {
        voice = voices.find((v) => v.id === 'takbeer-chime') ?? voice;
      }
    }

    if (settings.adhan.iqamaEnabled) {
      scheduler.startIqamaCountdown(prayer, settings.adhan.iqamaMinutes[prayer]);
    }

    setAdhanNotchState({
      kind: 'adhan',
      prayer,
      isFriday,
      cityLabel,
      timeFormatted,
      voice,
      notificationMode: effectiveMode,
      mode: effectiveMode === 'short' ? 'takbeer' : settings.adhan.mode,
      volume: settings.adhan.volume,
      fadeInSeconds: settings.adhan.fadeInSeconds,
      fadeOutEnabled: settings.adhan.fadeOutEnabled,
      fadeOutSeconds: settings.adhan.fadeOutSeconds,
      muted: effectiveMode === 'notification',
      iqamaMinutes: settings.adhan.iqamaEnabled ? settings.adhan.iqamaMinutes[prayer] : 0,
    });

    if (effectiveMode === 'notification') {
      notchDismissTimeout = setTimeout(() => {
        if (currentNotchState.kind === 'adhan') {
          setAdhanNotchState({ kind: 'hidden' });
        }
      }, 15_000);
    }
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
      textEn:
        'O Allah, Lord of this perfect call and established prayer, grant Muhammad al-Wasilah and excellence, and raise him to the praiseworthy station that You have promised him.',
      source: 'Sahih al-Bukhari (614)',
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
  if (settings.general.quietMode) return;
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

function openAndNavigate(target?: string): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (target) {
    mainWindow.webContents.send('main:navigate', target);
  }
}

function updateTrayMenu(settings: AppSettings): void {
  if (!tray) return;
  const activeCity = cityService.getActiveCity(settings);
  const timezone = getActiveTimezone(settings, activeCity);
  const snap = scheduler.getSnapshot();
  const nextTime = formatTimeInZone(
    snap.countdown.nextPrayerTimeIso,
    timezone,
    settings.general.digitStyle,
    settings.general.timeFormat,
  );
  const nextLabel = `${PRAYER_LABELS[snap.countdown.nextPrayer]} — ${nextTime}`;

  const template: Electron.MenuItemConstructorOptions[] = [
    { label: `${UI_STRINGS.nextPrayer}: ${nextLabel}`, enabled: false },
    { type: 'separator' },
    {
      label: UI_STRINGS.trayShow,
      click: () => openAndNavigate(),
    },
    {
      label: UI_STRINGS.trayQuran,
      click: () => openAndNavigate('quran'),
    },
    {
      label: UI_STRINGS.trayCompactNotch,
      type: 'checkbox',
      checked: settings.notches.floating.enabled,
      click: () => {
        const cur = settingsStore.getAll();
        const next = settingsStore.update({
          notches: {
            ...cur.notches,
            floating: {
              ...cur.notches.floating,
              enabled: !cur.notches.floating.enabled,
              hiddenUntilTimestamp: null,
            },
          },
        });
        void syncFloatingVisibility();
        updateTrayMenu(next);
        broadcastSettings(next);
      },
    },
    {
      label: UI_STRINGS.trayQuietMode,
      type: 'checkbox',
      checked: settings.general.quietMode,
      click: () => {
        const cur = settingsStore.getAll();
        const next = settingsStore.update({
          general: {
            ...cur.general,
            quietMode: !cur.general.quietMode,
          },
        });
        scheduler.updateConfig(next, cityService.getActiveCity(next));
        updateTrayMenu(next);
        broadcastSettings(next);
      },
    },
  ];

  if (currentNotchState.kind === 'adhan') {
    template.push(
      { type: 'separator' },
      {
        label: UI_STRINGS.trayStopAdhan,
        click: () => setAdhanNotchState({ kind: 'hidden' }),
      },
    );
  }

  template.push(
    { type: 'separator' },
    {
      label: UI_STRINGS.traySettings,
      click: () => openAndNavigate('settings'),
    },
    {
      label: UI_STRINGS.trayAbout,
      click: () => openAndNavigate('settings:about'),
    },
    { type: 'separator' },
    {
      label: UI_STRINGS.trayQuit,
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  );

  tray.setContextMenu(Menu.buildFromTemplate(template));
  tray.setToolTip(`${UI_STRINGS.appName} — ${nextLabel}`);
}

function setupCsp(): void {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const csp = isDev
    ? "default-src 'self' http://localhost:5173 ws://localhost:5173; script-src 'self' 'unsafe-inline' http://localhost:5173; style-src 'self' 'unsafe-inline' http://localhost:5173; font-src 'self' data: http://localhost:5173; img-src 'self' data: blob: https: http://localhost:5173; media-src 'self' adhan-media: https: blob: data:; frame-src 'self' adhan-media: blob:; connect-src 'self' http://localhost:5173 ws://localhost:5173 https:;"
    : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; media-src 'self' adhan-media: https: blob: data:; frame-src 'self' adhan-media: blob:; connect-src 'self' https:;";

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
    if (url.hostname === 'quran') {
      const parts = url.pathname.replace(/^\/+/, '').split('/');
      if (parts.length >= 2) {
        const resolved = quranDownloads?.resolveLocalAudioFile(parts[0], parts.slice(1).join('/'));
        if (resolved) {
          return net.fetch(pathToFileURL(resolved).toString());
        }
      }
      return new Response('Quran audio file not found', { status: 404 });
    }
    if (url.hostname === 'mushaf-imported' || url.hostname === 'mushaf-bundled') {
      const resolved = mushafWarsh?.resolvePdfFile(url.hostname, url.pathname);
      if (resolved) {
        return net.fetch(pathToFileURL(resolved).toString());
      }
      return new Response('Mushaf PDF not found', { status: 404 });
    }
    const resolved = audioLibrary.resolveAudioFile(url.hostname, url.pathname);
    if (!resolved) {
      return new Response('Audio resource not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(resolved).toString());
  });
}

function registerIpc(): void {
  ipcMain.handle('app:bootstrap', () => {
    const settings = settingsStore.getAll();
    const activeCity = cityService.getActiveCity(settings);
    const activeTimezone = getActiveTimezone(settings, activeCity);
    const snap = scheduler.getSnapshot();
    return {
      settings,
      today: snap.today,
      tomorrow: snap.tomorrow,
      countdown: snap.countdown,
      monitors: listMonitors(),
      voices: audioLibrary.listVoices(),
      activeCity,
      activeTimezone,
      notchState: currentNotchState,
      appVersion: app.getVersion(),
      developerName: DEVELOPER_NAME,
      githubUrl: GITHUB_URL,
      shouldShowWhatsNew: shouldShowWhatsNew(app.getVersion()),
      scheduleCacheCount: scheduleCache.getCachedMonthCount(),
    };
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const prev = settingsStore.getAll();
    const next = settingsStore.update(patch);
    const activeCity = cityService.getActiveCity(next);

    scheduler.updateConfig(next, activeCity);
    applyAutoLaunch(next);

    if (
      prev.notches.monitorId !== next.notches.monitorId ||
      prev.notches.floating.mode !== next.notches.floating.mode
    ) {
      if (adhanNotchWindow && !adhanNotchWindow.isDestroyed()) {
        positionAdhanNotch(adhanNotchWindow, next.notches.monitorId);
      }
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

    void syncFloatingVisibility();
    updateTrayMenu(next);
    broadcastSettings(next);
    return next;
  });

  ipcMain.handle('settings:reset', () => {
    const next = settingsStore.reset();
    const activeCity = cityService.getActiveCity(next);
    scheduler.updateConfig(next, activeCity);
    applyAutoLaunch(next);
    void syncFloatingVisibility();
    updateTrayMenu(next);
    broadcastSettings(next);
    return next;
  });

  ipcMain.handle('cities:search', (_e, query: string, limit = 60, regionFilter = 'all') => {
    return cityService.search(query, limit, regionFilter);
  });

  ipcMain.handle('cities:get', (_e, id: string) => {
    return cityService.getById(id);
  });

  ipcMain.handle('cities:detect', async (): Promise<GeoLocationResult> => {
    try {
      const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        latitude?: number;
        longitude?: number;
        city?: string;
        country?: string;
        timezone?: { id?: string };
      };
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const nearest = cityService.findNearest(data.latitude, data.longitude);
        return {
          ok: true,
          city: nearest ?? DEFAULT_CITY,
          detectedLat: data.latitude,
          detectedLng: data.longitude,
          detectedLabel: data.city,
          detectedCountry: data.country,
          detectedTimezone: data.timezone?.id,
        };
      }
      throw new Error('Missing coordinates in geolocation response');
    } catch {
      return {
        ok: false,
        city: DEFAULT_CITY,
        error: 'Offline or geolocation service unavailable — retained fallback location (Algiers).',
      };
    }
  });

  ipcMain.handle('prayer:monthly', (_e, year: number, month: number) => {
    const settings = settingsStore.getAll();
    const city = cityService.getActiveCity(settings);
    const coords = getActiveCoordinates(settings, city);
    const timezone = getActiveTimezone(settings, city);
    const cacheKey = scheduleCache.buildKey(year, month, coords, timezone, settings.calculation);
    const cached = scheduleCache.getMonth(cacheKey);
    if (cached) return cached;

    const computed = computeMonthlyTimetable(year, month, coords, settings.calculation, timezone);
    scheduleCache.setMonth(cacheKey, computed);
    return computed;
  });

  ipcMain.handle('adhkar:list', () => allAdhkar);

  ipcMain.handle('audio:import-dialog', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Adhan Audio File',
      properties: ['openFile'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'ogg', 'wav', 'oga', 'm4a'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const voice = audioLibrary.importFromPath(res.filePaths[0]);
    if (voice) broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:import-path', (_e, filePath: string) => {
    const voice = audioLibrary.importFromPath(filePath);
    if (voice) broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:import-buffer', (_e, fileName: string, buffer: ArrayBuffer) => {
    const voice = audioLibrary.importFromBuffer(fileName, buffer);
    if (voice) broadcastSettings(settingsStore.getAll());
    return voice;
  });

  ipcMain.handle('audio:delete-custom', (_e, voiceId: string) => {
    const updated = audioLibrary.deleteCustomVoice(voiceId);
    broadcastSettings(settingsStore.getAll());
    return updated;
  });

  ipcMain.handle('audio:cache-voice', async (_e, voiceId: string) => {
    const res = await audioLibrary.cacheMuezzinVoice(voiceId);
    if (res.ok) {
      broadcastSettings(settingsStore.getAll());
    }
    return res;
  });

  ipcMain.handle('app:open-external', async (_e, rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        await shell.openExternal(parsed.toString());
        return true;
      }
    } catch {
      // ignore invalid URLs
    }
    return false;
  });

  ipcMain.handle('app:open-path', async (_e, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const err = await shell.openPath(filePath);
    return !err;
  });

  ipcMain.handle('app:show-item', (_e, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) return false;
    shell.showItemInFolder(filePath);
    return true;
  });

  // Quran offline audio downloads
  ipcMain.handle('quran:downloads-list', () => quranDownloads.getSnapshot());
  ipcMain.handle('quran:download-surah', (_e, reciterId: string, surahNumber: number) =>
    quranDownloads.downloadSurah(reciterId, surahNumber),
  );
  ipcMain.handle('quran:cancel-download', (_e, reciterId: string, surahNumber: number) => {
    quranDownloads.cancelDownload(reciterId, surahNumber);
  });
  ipcMain.handle('quran:delete-download', (_e, reciterId: string, surahNumber: number) =>
    quranDownloads.deleteDownload(reciterId, surahNumber),
  );
  ipcMain.handle('quran:clear-downloads', () => quranDownloads.clearAllDownloads());

  // Tajweed Mushaf (Warsh) & PDF export
  ipcMain.handle('mushaf:get-source-info', () => mushafWarsh.getSourceInfo());
  ipcMain.handle('mushaf:import-pdf', async () => {
    if (!mainWindow) return mushafWarsh.getSourceInfo();
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Tajweed Warsh Mushaf PDF',
      properties: ['openFile'],
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return mushafWarsh.getSourceInfo();
    }
    return mushafWarsh.importLocalPdf(res.filePaths[0]);
  });
  ipcMain.handle('mushaf:get-surah', (_e, surahNumber: number) => mushafWarsh.getSurah(surahNumber));
  ipcMain.handle(
    'mushaf:export-pdf',
    async (_e, req: MushafPdfExportRequest): Promise<MushafPdfExportResult> => {
      if (!mainWindow) {
        return { ok: false, error: 'Main window unavailable' };
      }
      const defaultFileName =
        req.scope === 'surah' && req.surahNumber
          ? `Yusr-Mushaf-Warsh-Surah-${String(req.surahNumber).padStart(3, '0')}.pdf`
          : MUSHAF_DEFAULT_EXPORT_FILENAME;

      const saveRes = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Tajweed Mushaf (Warsh) PDF',
        defaultPath: path.join(app.getPath('documents'), defaultFileName),
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      });

      if (saveRes.canceled || !saveRes.filePath) {
        return { ok: false, canceled: true };
      }

      try {
        const result = await mushafWarsh.exportToPdf(req, saveRes.filePath, (statusText, percent) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('mushaf:pdf-progress', { statusText, percent });
          }
        });
        return {
          ok: true,
          savedPath: saveRes.filePath,
          sizeBytes: result.sizeBytes,
          modeUsed: result.modeUsed,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'PDF generation failed',
        };
      }
    },
  );

  // Islamic Books reader
  ipcMain.handle('books:get-state', () => islamicBooks.getUserState());
  ipcMain.handle('books:get-section', (_e, bookId: string, sectionId: number) =>
    islamicBooks.getSectionContent(bookId, sectionId),
  );
  ipcMain.handle('books:save-bookmark', (_e, bookmark: IslamicBookBookmark, fontSize?: number) =>
    islamicBooks.saveBookmark(bookmark, fontSize),
  );
  ipcMain.handle('books:set-font-size', (_e, fontSize: number) => islamicBooks.setFontSize(fontSize));

  // Istighfar / Tasbih counter
  ipcMain.handle('istighfar:get-stats', () => {
    const s = settingsStore.getAll();
    const tz = getActiveTimezone(s, cityService.getActiveCity(s));
    return istighfarService.getStats(tz);
  });
  ipcMain.handle('istighfar:save-stats', (_e, stats: IstighfarStats) => {
    const s = settingsStore.getAll();
    const tz = getActiveTimezone(s, cityService.getActiveCity(s));
    return istighfarService.saveStats(stats, tz);
  });

  ipcMain.handle('dev:preview-adhan', (_e, prayer?: ObligatoryPrayerName) => {
    const snap = scheduler.getSnapshot();
    const chosen: ObligatoryPrayerName =
      prayer ?? (snap.countdown.nextPrayer === 'sunrise' ? 'dhuhr' : snap.countdown.nextPrayer);
    showAdhanForPrayer(chosen, snap.today.hijri.isFriday, snap.today.times[chosen], 'full');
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

  ipcMain.handle('notch:snooze-adhan', (_e, minutes = 5) => {
    if (currentNotchState.kind === 'adhan' || currentNotchState.kind === 'pre_adhan') {
      const prayer = currentNotchState.prayer;
      const snap = scheduler.getSnapshot();
      scheduler.scheduleSnooze(prayer, minutes, snap.today.times[prayer]);
      setAdhanNotchState({ kind: 'hidden' });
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
    openAndNavigate(tab);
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
    const menu = Menu.buildFromTemplate([
      {
        label: UI_STRINGS.ctxLock,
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
        label: UI_STRINGS.ctxHide1h,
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
          void syncFloatingVisibility();
          broadcastSettings(next);
        },
      },
      { type: 'separator' },
      {
        label: UI_STRINGS.ctxOpenQuran,
        click: () => openAndNavigate('quran'),
      },
      {
        label: UI_STRINGS.ctxSettings,
        click: () => openAndNavigate('settings:notches'),
      },
    ]);
    menu.popup({ window: floatingNotchWindow });
  });
}

async function bootstrap(): Promise<void> {
  if (process.platform === 'win32') {
    app.setAppUserModelId('dz.adhan.desktop');
  }

  setupCsp();
  registerMediaProtocol();

  settingsStore = new SettingsStore();
  fullscreenDetector = new FullscreenDetector();
  cityService = new CityDirectoryService();
  audioLibrary = new AudioLibraryService(
    resolveResource('assets', 'adhan'),
    path.join(app.getPath('userData'), 'custom-adhan'),
  );
  scheduleCache = new ScheduleCacheService(app.getPath('userData'));
  quranDownloads = new QuranDownloadService(app.getPath('userData'), (ev) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('quran:download-progress', ev);
    }
  });
  mushafWarsh = new MushafWarshService(app.getPath('userData'), resolveResource('assets', 'mushaf'));
  islamicBooks = new IslamicBooksService(app.getPath('userData'));
  istighfarService = new IstighfarService(app.getPath('userData'));

  cityService.load(
    resolveResource('data', 'cities.json'),
    resolveResource('data', 'global-cities.json'),
  );

  const adhkarPath = resolveResource('data', 'adhkar.json');
  allAdhkar = JSON.parse(fs.readFileSync(adhkarPath, 'utf8')) as AdhkarItem[];

  const settings = settingsStore.getAll();
  const activeCity = cityService.getActiveCity(settings);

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
      if (current.general.quietMode) return;
      const c = cityService.getActiveCity(current);
      const tz = getActiveTimezone(current, c);
      const cityLabel = cityService.getCityDisplayName(current, c);
      const timeFormatted = formatTimeInZone(
        prayerTimeIso,
        tz,
        current.general.digitStyle,
        current.general.timeFormat,
      );

      if (current.adhan.systemToastOnPrayer) {
        showNativeDesktopToast(
          `${PRAYER_LABELS[prayer]} in ${minutesRemaining} minutes`,
          `${cityLabel} · Scheduled at ${timeFormatted}`,
        );
      }

      if (!current.notches.adhanNotchEnabled) return;
      void (async () => {
        if (await shouldHideForFullscreen(current)) return;
        setAdhanNotchState({
          kind: 'pre_adhan',
          prayer,
          minutesRemaining,
          cityLabel,
          timeFormatted,
        });
        notchDismissTimeout = setTimeout(() => {
          if (currentNotchState.kind === 'pre_adhan') {
            setAdhanNotchState({ kind: 'hidden' });
          }
        }, 12_000);
      })();
    },
    onAdhan: (prayer, isFriday, prayerTimeIso, mode) => {
      showAdhanForPrayer(prayer, isFriday, prayerTimeIso, mode);
    },
    onAdhkarReminder: (item) => {
      showAdhkarNotch(item);
    },
    onRecompute: (today) => {
      const current = settingsStore.getAll();
      const c = cityService.getActiveCity(current);
      const coords = getActiveCoordinates(current, c);
      const tz = getActiveTimezone(current, c);
      const [yStr, mStr] = today.dateKey.split('-');
      const year = Number(yStr);
      const month = Number(mStr);
      if (Number.isFinite(year) && Number.isFinite(month)) {
        const key = scheduleCache.buildKey(year, month, coords, tz, current.calculation);
        if (!scheduleCache.getMonth(key)) {
          scheduleCache.setMonth(key, computeMonthlyTimetable(year, month, coords, current.calculation, tz));
        }
      }
      updateTrayMenu(current);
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
  tray.on('double-click', () => openAndNavigate());

  scheduler.start();
  updateTrayMenu(settings);
  applyAutoLaunch(settings);
  void syncFloatingVisibility();

  setupUpdater({ autoUpdateEnabled: settings.general.autoUpdateEnabled ?? true });
  setMainWindowRef(mainWindow);
  mainWindow.webContents.once('did-finish-load', () => {
    pushUpdaterState();
    if (shouldShowWhatsNew(app.getVersion())) {
      mainWindow?.webContents.send('updater:whats-new', app.getVersion());
    }
  });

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

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => openAndNavigate());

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

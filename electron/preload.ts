import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AdhanNotchState,
  AdhanVoice,
  AdhkarItem,
  AppBootstrapPayload,
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  GeoLocationResult,
  ObligatoryPrayerName,
  UpdaterState,
} from '../src/shared/types';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? (T[K] extends Array<unknown> ? T[K] : DeepPartial<T[K]>) : T[K];
};

const api = {
  getBootstrap: (): Promise<AppBootstrapPayload> => ipcRenderer.invoke('app:bootstrap'),
  updateSettings: (patch: DeepPartial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', patch),
  resetSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:reset'),

  searchCities: (query: string, limit?: number): Promise<City[]> =>
    ipcRenderer.invoke('cities:search', query, limit),
  getCityById: (id: string): Promise<City | null> => ipcRenderer.invoke('cities:get', id),
  detectMyCity: (): Promise<GeoLocationResult> => ipcRenderer.invoke('cities:detect'),

  getMonthlyTimetable: (year: number, month: number): Promise<ComputedPrayerTimes[]> =>
    ipcRenderer.invoke('prayer:monthly', year, month),
  getAllAdhkar: (): Promise<AdhkarItem[]> => ipcRenderer.invoke('adhkar:list'),

  importAudioDialog: (): Promise<AdhanVoice | null> => ipcRenderer.invoke('audio:import-dialog'),
  importAudioFromDrop: (file: File): Promise<AdhanVoice | null> => {
    let filePath = '';
    try {
      filePath = webUtils.getPathForFile(file);
    } catch {
      filePath = '';
    }
    if (filePath) {
      return ipcRenderer.invoke('audio:import-path', filePath);
    }
    return file.arrayBuffer().then((buf) => ipcRenderer.invoke('audio:import-buffer', file.name, buf));
  },
  deleteCustomVoice: (voiceId: string): Promise<AdhanVoice[]> =>
    ipcRenderer.invoke('audio:delete-custom', voiceId),

  previewAdhanNotch: (prayer?: ObligatoryPrayerName): Promise<void> =>
    ipcRenderer.invoke('dev:preview-adhan', prayer),
  simulateAdhanIn: (seconds: number, prayer?: ObligatoryPrayerName): Promise<void> =>
    ipcRenderer.invoke('dev:simulate-adhan', seconds, prayer),
  previewAdhkar: (): Promise<void> => ipcRenderer.invoke('dev:preview-adhkar'),

  stopAdhan: (): Promise<void> => ipcRenderer.invoke('notch:stop-adhan'),
  toggleMuteAdhan: (): Promise<void> => ipcRenderer.invoke('notch:toggle-mute'),
  dismissNotch: (): Promise<void> => ipcRenderer.invoke('notch:dismiss'),
  notifyAdhanAudioEnded: (): Promise<void> => ipcRenderer.invoke('notch:audio-ended'),

  setNotchIgnoreMouseEvents: (windowKind: 'adhan' | 'floating', ignore: boolean): Promise<void> =>
    ipcRenderer.invoke('window:set-ignore-mouse', windowKind, ignore),
  openMainWindow: (tab?: string): Promise<void> => ipcRenderer.invoke('window:open-main', tab),
  moveFloatingNotch: (dx: number, dy: number, commitSnap: boolean): Promise<void> =>
    ipcRenderer.invoke('floating:move', dx, dy, commitSnap),
  setFloatingExpanded: (expanded: boolean): Promise<void> =>
    ipcRenderer.invoke('floating:set-expanded', expanded),
  showFloatingContextMenu: (): Promise<void> => ipcRenderer.invoke('floating:context-menu'),

  // ── Auto-updater ────────────────────────────────────────────────────────
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke('updater:check'),
  downloadUpdate: (): Promise<void> => ipcRenderer.invoke('updater:download'),
  quitAndInstall: (): Promise<void> => ipcRenderer.invoke('updater:quit-and-install'),
  getUpdaterState: (): Promise<UpdaterState> => ipcRenderer.invoke('updater:get-state'),
  dismissWhatsNew: (version: string): Promise<void> =>
    ipcRenderer.invoke('updater:whats-new-dismiss', version),

  onUpdaterState: (cb: (state: UpdaterState) => void): (() => void) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handler = (_e: Electron.IpcRendererEvent, state: UpdaterState) => cb(state);
    ipcRenderer.on('updater:state', handler);
    return () => ipcRenderer.removeListener('updater:state', handler);
  },

  onWhatsNew: (cb: (version: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, version: string) => cb(version);
    ipcRenderer.on('updater:whats-new', handler);
    return () => ipcRenderer.removeListener('updater:whats-new', handler);
  },

  // ── Existing event listeners ────────────────────────────────────────────
  onStateTick: (
    cb: (data: { today: ComputedPrayerTimes; tomorrow: ComputedPrayerTimes; countdown: CountdownState }) => void,
  ): (() => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      data: { today: ComputedPrayerTimes; tomorrow: ComputedPrayerTimes; countdown: CountdownState },
    ) => cb(data);
    ipcRenderer.on('scheduler:tick', handler);
    return () => ipcRenderer.removeListener('scheduler:tick', handler);
  },

  onSettingsChanged: (cb: (payload: { settings: AppSettings; activeCity: City; voices: AdhanVoice[] }) => void): (() => void) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      payload: { settings: AppSettings; activeCity: City; voices: AdhanVoice[] },
    ) => cb(payload);
    ipcRenderer.on('settings:changed', handler);
    return () => ipcRenderer.removeListener('settings:changed', handler);
  },

  onAdhanNotchState: (cb: (state: AdhanNotchState) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: AdhanNotchState) => cb(state);
    ipcRenderer.on('notch:state', handler);
    return () => ipcRenderer.removeListener('notch:state', handler);
  },

  onNavigateTab: (cb: (tab: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, tab: string) => cb(tab);
    ipcRenderer.on('main:navigate', handler);
    return () => ipcRenderer.removeListener('main:navigate', handler);
  },
};

contextBridge.exposeInMainWorld('adhanApi', api);

export type AdhanBridgeApi = typeof api;

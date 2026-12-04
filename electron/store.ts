import Store from 'electron-store';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import type { AppSettings, ObligatoryPrayerName } from '../src/shared/types';

const OBLIGATORY: ObligatoryPrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function deepMerge<T extends Record<string, unknown>>(base: T, patch: Partial<T>): T {
  const result = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      result[k] = deepMerge(base[k] as Record<string, unknown>, v as Record<string, unknown>);
    } else if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
}

function normalizeSettings(raw: AppSettings, patch?: Partial<AppSettings>): AppSettings {
  const next: AppSettings = {
    ...raw,
    adhan: {
      ...raw.adhan,
      enabledPrayers: { ...raw.adhan.enabledPrayers },
      prayerModes: { ...raw.adhan.prayerModes },
    },
  };

  if (patch?.adhan?.prayerModes) {
    for (const p of OBLIGATORY) {
      next.adhan.enabledPrayers[p] = next.adhan.prayerModes[p] !== 'silent';
    }
  } else if (patch?.adhan?.enabledPrayers) {
    for (const p of OBLIGATORY) {
      if (!next.adhan.enabledPrayers[p]) {
        next.adhan.prayerModes[p] = 'silent';
      } else if (next.adhan.prayerModes[p] === 'silent') {
        next.adhan.prayerModes[p] = 'full';
      }
    }
  } else {
    for (const p of OBLIGATORY) {
      if (!next.adhan.enabledPrayers[p] && next.adhan.prayerModes[p] !== 'silent') {
        next.adhan.prayerModes[p] = 'silent';
      }
    }
  }

  return next;
}

export class SettingsStore {
  private store: Store<AppSettings>;

  constructor() {
    this.store = new Store<AppSettings>({
      name: 'adhan-dz-settings',
      defaults: DEFAULT_SETTINGS,
    });
  }

  getAll(): AppSettings {
    const raw = this.store.store;
    const merged = deepMerge(
      DEFAULT_SETTINGS as unknown as Record<string, unknown>,
      raw as unknown as Record<string, unknown>,
    ) as unknown as AppSettings;
    return normalizeSettings(merged);
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const current = this.getAll();
    const merged = deepMerge(
      current as unknown as Record<string, unknown>,
      patch as unknown as Record<string, unknown>,
    ) as unknown as AppSettings;
    const normalized = normalizeSettings(merged, patch);
    this.store.store = normalized;
    return normalized;
  }

  reset(): AppSettings {
    this.store.store = DEFAULT_SETTINGS;
    return DEFAULT_SETTINGS;
  }
}

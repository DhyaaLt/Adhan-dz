import Store from 'electron-store';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import type { AppSettings } from '../src/shared/types';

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
    return deepMerge(DEFAULT_SETTINGS as unknown as Record<string, unknown>, raw as unknown as Record<string, unknown>) as unknown as AppSettings;
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const merged = deepMerge(this.getAll() as unknown as Record<string, unknown>, patch as unknown as Record<string, unknown>) as unknown as AppSettings;
    this.store.store = merged;
    return merged;
  }

  reset(): AppSettings {
    this.store.store = DEFAULT_SETTINGS;
    return DEFAULT_SETTINGS;
  }
}

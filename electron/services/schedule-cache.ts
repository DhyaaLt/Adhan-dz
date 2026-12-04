import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, ComputedPrayerTimes } from '../../src/shared/types';

interface CacheEntry {
  cachedAt: number;
  rows: ComputedPrayerTimes[];
}

const MAX_CACHED_MONTHS = 36;

export class ScheduleCacheService {
  private readonly cachePath: string;
  private entries: Record<string, CacheEntry> = {};

  constructor(userDataDir: string) {
    this.cachePath = path.join(userDataDir, 'schedule-cache.json');
    this.load();
  }

  private load(): void {
    if (!fs.existsSync(this.cachePath)) {
      this.entries = {};
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.cachePath, 'utf8')) as Record<string, CacheEntry>;
      if (parsed && typeof parsed === 'object') {
        this.entries = parsed;
      }
    } catch {
      this.entries = {};
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.cachePath), { recursive: true });
      fs.writeFileSync(this.cachePath, JSON.stringify(this.entries), 'utf8');
    } catch {
      // ignore disk write issues in constrained environments
    }
  }

  buildKey(
    year: number,
    month: number,
    coords: { lat: number; lng: number },
    timezone: string,
    calc: AppSettings['calculation'],
  ): string {
    const offsetsKey = `${calc.offsets.fajr},${calc.offsets.sunrise},${calc.offsets.dhuhr},${calc.offsets.asr},${calc.offsets.maghrib},${calc.offsets.isha}`;
    return [
      `${year}-${String(month).padStart(2, '0')}`,
      coords.lat.toFixed(4),
      coords.lng.toFixed(4),
      timezone,
      calc.method,
      calc.fajrAngle,
      calc.ishaAngle,
      calc.asrSchool,
      calc.highLatitudeRule,
      calc.imsakOffsetMinutes,
      calc.hijriAdjustment,
      offsetsKey,
    ].join('|');
  }

  getMonth(key: string): ComputedPrayerTimes[] | null {
    return this.entries[key]?.rows ?? null;
  }

  setMonth(key: string, rows: ComputedPrayerTimes[]): void {
    this.entries[key] = {
      cachedAt: Date.now(),
      rows,
    };

    const keys = Object.keys(this.entries);
    if (keys.length > MAX_CACHED_MONTHS) {
      keys.sort((a, b) => this.entries[a].cachedAt - this.entries[b].cachedAt);
      for (const obsolete of keys.slice(0, keys.length - MAX_CACHED_MONTHS)) {
        delete this.entries[obsolete];
      }
    }

    this.save();
  }

  getCachedMonthCount(): number {
    return Object.keys(this.entries).length;
  }
}

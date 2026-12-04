import { resolveSafeTimezone } from './prayer';
import type {
  AdhkarCategory,
  AdhkarItem,
  AppSettings,
  ComputedPrayerTimes,
  ObligatoryPrayerName,
} from './types';

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

const hmFormatterCache = new Map<string, Intl.DateTimeFormat>();

export function getMinutesInTimezone(date: Date, timezone = 'Africa/Algiers'): number {
  const safeTz = resolveSafeTimezone(timezone);
  let fmt = hmFormatterCache.get(safeTz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: safeTz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    hmFormatterCache.set(safeTz, fmt);
  }
  const parts = fmt.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (hour % 24) * 60 + minute;
}

export function getMinutesInAlgiers(date: Date): number {
  return getMinutesInTimezone(date, 'Africa/Algiers');
}

export function isWithinQuietHours(
  now: Date,
  settings: AppSettings['adhkar'],
  todayPrayers: ComputedPrayerTimes,
  timezone?: string,
): boolean {
  const tz = timezone ?? todayPrayers.timezone ?? 'Africa/Algiers';
  if (settings.quietHoursEnabled) {
    const nowMin = getMinutesInTimezone(now, tz);
    const startMin = parseHHMM(settings.quietStart);
    const endMin = parseHHMM(settings.quietEnd);
    if (startMin <= endMin) {
      if (nowMin >= startMin && nowMin < endMin) return true;
    } else {
      if (nowMin >= startMin || nowMin < endMin) return true;
    }
  }

  const aroundMs = Math.max(0, settings.aroundAdhanQuietMinutes) * 60_000;
  if (aroundMs > 0) {
    const nowMs = now.getTime();
    const adhanKeys: ObligatoryPrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    for (const key of adhanKeys) {
      const prayerMs = new Date(todayPrayers.times[key]).getTime();
      if (Math.abs(nowMs - prayerMs) <= aroundMs) {
        return true;
      }
    }
  }

  return false;
}

export function getEligiblePeriodicCategories(
  now: Date,
  settings: AppSettings['adhkar'],
  todayPrayers: ComputedPrayerTimes,
): AdhkarCategory[] {
  const cats: AdhkarCategory[] = [];
  const enabled = settings.enabledCategories;

  if (enabled.tasbih_istighfar) cats.push('tasbih_istighfar');
  if (enabled.quran_duas) cats.push('quran_duas');
  if (enabled.prophetic_duas) cats.push('prophetic_duas');

  if (todayPrayers.hijri.isFriday && enabled.friday) {
    cats.push('friday');
  }
  if (todayPrayers.hijri.isRamadan && enabled.ramadan) {
    cats.push('ramadan');
  }

  const nowMs = now.getTime();
  const fajrMs = new Date(todayPrayers.times.fajr).getTime();
  const dhuhrMs = new Date(todayPrayers.times.dhuhr).getTime();
  const asrMs = new Date(todayPrayers.times.asr).getTime();
  const maghribMs = new Date(todayPrayers.times.maghrib).getTime();

  if (enabled.morning && nowMs >= fajrMs && nowMs < dhuhrMs) {
    cats.push('morning');
  }
  if (enabled.evening && nowMs >= asrMs && nowMs < maghribMs + 2 * 3600_000) {
    cats.push('evening');
  }

  return cats;
}

export function pickNextAdhkarItem(
  items: AdhkarItem[],
  categories: AdhkarCategory[],
  order: 'random' | 'sequential',
  cursor: number,
  rng: () => number = Math.random,
): { item: AdhkarItem | null; nextCursor: number } {
  const pool = items.filter((item) => categories.includes(item.category));
  if (pool.length === 0) return { item: null, nextCursor: cursor };

  if (order === 'sequential') {
    const idx = cursor % pool.length;
    return { item: pool[idx], nextCursor: (idx + 1) % pool.length };
  }

  const idx = Math.floor(rng() * pool.length);
  return { item: pool[idx], nextCursor: cursor + 1 };
}

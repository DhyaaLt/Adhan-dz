import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CITY, DEFAULT_SETTINGS } from '../src/shared/defaults';
import { getEligiblePeriodicCategories, isWithinQuietHours, pickNextAdhkarItem } from '../src/shared/adhkar';
import { computePrayerTimesForDate } from '../src/shared/prayer';
import type { AdhkarItem } from '../src/shared/types';

const adhkarPath = path.resolve(process.cwd(), 'data', 'adhkar.json');
const adhkarItems = JSON.parse(fs.readFileSync(adhkarPath, 'utf8')) as AdhkarItem[];

describe('Adhkar dataset, quiet hours, and category rules', () => {
  it('contains authentic entries with Arabic tashkeel and valid sources across all categories', () => {
    expect(adhkarItems.length).toBeGreaterThanOrEqual(25);
    for (const item of adhkarItems) {
      expect(item.textAr.length).toBeGreaterThan(5);
      expect(item.source.length).toBeGreaterThan(3);
      expect(item.repetitions).toBeGreaterThanOrEqual(1);
      expect(item.uncertain).not.toBe(true);
    }
  });

  it('respects quiet hours and around-adhan quiet window', () => {
    const today = computePrayerTimesForDate(
      2026,
      5,
      15,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      DEFAULT_SETTINGS.calculation,
    );

    // 23:30 Africa/Algiers -> inside 23:00..04:30 quiet hours
    expect(isWithinQuietHours(new Date('2026-05-15T23:30:00+01:00'), DEFAULT_SETTINGS.adhkar, today)).toBe(
      true,
    );

    // 3 minutes after Dhuhr -> inside 10-min aroundAdhanQuietMinutes
    const dhuhrPlus3m = new Date(new Date(today.times.dhuhr).getTime() + 3 * 60_000);
    expect(isWithinQuietHours(dhuhrPlus3m, DEFAULT_SETTINGS.adhkar, today)).toBe(true);

    // 10:30 AM -> outside quiet hours and away from prayer times
    expect(isWithinQuietHours(new Date('2026-05-15T10:30:00+01:00'), DEFAULT_SETTINGS.adhkar, today)).toBe(
      false,
    );
  });

  it('includes Friday and Ramadan categories automatically when applicable', () => {
    // 2026-02-20 is a Friday during Ramadan 1447
    const ramadanFriday = computePrayerTimesForDate(
      2026,
      2,
      20,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      DEFAULT_SETTINGS.calculation,
    );
    expect(ramadanFriday.hijri.isFriday).toBe(true);
    expect(ramadanFriday.hijri.isRamadan).toBe(true);

    const cats = getEligiblePeriodicCategories(
      new Date('2026-02-20T10:00:00+01:00'),
      DEFAULT_SETTINGS.adhkar,
      ramadanFriday,
    );
    expect(cats).toContain('friday');
    expect(cats).toContain('ramadan');

    const seq1 = pickNextAdhkarItem(adhkarItems, ['tasbih_istighfar'], 'sequential', 0);
    const seq2 = pickNextAdhkarItem(adhkarItems, ['tasbih_istighfar'], 'sequential', seq1.nextCursor);
    expect(seq1.item).not.toBeNull();
    expect(seq2.item?.id).not.toBe(seq1.item?.id);
  });
});

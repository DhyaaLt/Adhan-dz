import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CITY, DEFAULT_SETTINGS } from '../src/shared/defaults';
import {
  computeHijriDate,
  computePrayerTimesForDate,
  formatTimeAlgiers,
} from '../src/shared/prayer';

interface AlAdhanRefEntry {
  city: string;
  lat: number;
  lng: number;
  date: string; // DD-MM-YYYY
  timings: Record<string, string>;
}

const refPath = path.resolve(process.cwd(), 'tests', 'fixtures', 'aladhan-algeria-ref.json');
const alAdhanRef = JSON.parse(fs.readFileSync(refPath, 'utf8')) as AlAdhanRefEntry[];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

describe('Prayer-time calculation & AlAdhan Algeria parity', () => {
  it('applies per-prayer minute offsets accurately', () => {
    const base = computePrayerTimesForDate(
      2026,
      4,
      10,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      DEFAULT_SETTINGS.calculation,
    );

    const shifted = computePrayerTimesForDate(
      2026,
      4,
      10,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      {
        ...DEFAULT_SETTINGS.calculation,
        offsets: { fajr: 3, sunrise: -2, dhuhr: 5, asr: -1, maghrib: 2, isha: 4 },
      },
    );

    expect(new Date(shifted.times.fajr).getTime() - new Date(base.times.fajr).getTime()).toBe(3 * 60_000);
    expect(new Date(shifted.times.sunrise).getTime() - new Date(base.times.sunrise).getTime()).toBe(-2 * 60_000);
    expect(new Date(shifted.times.dhuhr).getTime() - new Date(base.times.dhuhr).getTime()).toBe(5 * 60_000);
    expect(new Date(shifted.times.asr).getTime() - new Date(base.times.asr).getTime()).toBe(-1 * 60_000);
    expect(new Date(shifted.times.maghrib).getTime() - new Date(base.times.maghrib).getTime()).toBe(2 * 60_000);
    expect(new Date(shifted.times.isha).getTime() - new Date(base.times.isha).getTime()).toBe(4 * 60_000);
  });

  it('computes Imsak, Sunnah Midnight, Last Third, and Hijri +/- 2 day adjustment', () => {
    const res = computePrayerTimesForDate(
      2026,
      5,
      15,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      DEFAULT_SETTINGS.calculation,
    );

    const fajrMs = new Date(res.times.fajr).getTime();
    const imsakMs = new Date(res.times.imsak).getTime();
    expect(fajrMs - imsakMs).toBe(10 * 60_000);
    expect(new Date(res.times.lastThird).getTime()).toBeGreaterThan(
      new Date(res.times.midnight).getTime(),
    );

    const h0 = computeHijriDate(2026, 5, 15, 0);
    const hPlus2 = computeHijriDate(2026, 5, 15, 2);
    const hMinus1 = computeHijriDate(2026, 5, 15, -1);
    expect(hPlus2.day !== h0.day || hPlus2.month !== h0.month).toBe(true);
    expect(hMinus1.day !== h0.day || hMinus1.month !== h0.month).toBe(true);
  });

  it('matches AlAdhan Algeria method (method=19) within <= 2 minutes for Algiers, Constantine, Oran, Tamanrasset, and Ghardaia', () => {
    const diffs: string[] = [];
    let maxAbsDiff = 0;

    for (const entry of alAdhanRef) {
      const [dd, mm, yyyy] = entry.date.split('-').map(Number);
      const computed = computePrayerTimesForDate(
        yyyy,
        mm,
        dd,
        { lat: entry.lat, lng: entry.lng },
        DEFAULT_SETTINGS.calculation,
      );

      const pairs: Array<[keyof typeof computed.times, string]> = [
        ['fajr', 'Fajr'],
        ['sunrise', 'Sunrise'],
        ['dhuhr', 'Dhuhr'],
        ['asr', 'Asr'],
        ['maghrib', 'Maghrib'],
        ['isha', 'Isha'],
      ];

      const rowDiffs: string[] = [];
      for (const [localKey, apiKey] of pairs) {
        const localTime = formatTimeAlgiers(computed.times[localKey], 'western');
        const apiTime = entry.timings[apiKey];
        const diff = Math.abs(toMinutes(localTime) - toMinutes(apiTime));
        if (diff > maxAbsDiff) maxAbsDiff = diff;
        rowDiffs.push(`${apiKey}:${localTime}/${apiTime}(Δ${diff}m)`);
        expect(diff, `${entry.city} ${entry.date} ${apiKey}: local=${localTime} vs api=${apiTime}`).toBeLessThanOrEqual(2);
      }
      diffs.push(`${entry.city} ${entry.date} -> ${rowDiffs.join(', ')}`);
    }

    console.info(`AlAdhan Algeria (method=19) comparison (max diff = ${maxAbsDiff} min):\n` + diffs.join('\n'));
    expect(maxAbsDiff).toBeLessThanOrEqual(2);
  });
});

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import { computePrayerTimesForDate, formatTimeInZone } from '../src/shared/prayer';
import { buildSurahAudioUrl, QURAN_RECITERS, SURAHS } from '../src/shared/quran';
import { buildCityIndex, searchCities } from '../src/shared/search';
import type { City } from '../src/shared/types';

const globalPath = path.resolve(process.cwd(), 'data', 'global-cities.json');
const globalCities = JSON.parse(fs.readFileSync(globalPath, 'utf8')) as City[];

describe('Global cities, timezones, and Quran catalog', () => {
  it('validates all global cities have valid coordinates and IANA timezones', () => {
    expect(globalCities.length).toBeGreaterThanOrEqual(80);
    for (const c of globalCities) {
      expect(Number.isFinite(c.lat)).toBe(true);
      expect(Number.isFinite(c.lng)).toBe(true);
      expect(c.lat).toBeGreaterThanOrEqual(-90);
      expect(c.lat).toBeLessThanOrEqual(90);
      expect(c.lng).toBeGreaterThanOrEqual(-180);
      expect(c.lng).toBeLessThanOrEqual(180);
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: c.timezone })).not.toThrow();
    }

    const index = buildCityIndex(globalCities);
    expect(searchCities(index, 'London')[0]?.id).toBe('gl-gb-london');
    expect(searchCities(index, 'Makkah')[0]?.id).toBe('gl-sa-makkah');
    expect(searchCities(index, 'New York', 10, 'North America')[0]?.id).toBe('gl-us-newyork');
  });

  it('computes accurate prayer times in non-Algiers global timezones', () => {
    const london = globalCities.find((c) => c.id === 'gl-gb-london')!;
    const computed = computePrayerTimesForDate(
      2026,
      6,
      21,
      { lat: london.lat, lng: london.lng },
      { ...DEFAULT_SETTINGS.calculation, method: 'mwl' },
      london.timezone,
    );
    expect(computed.timezone).toBe('Europe/London');
    const dhuhrLocal = formatTimeInZone(computed.times.dhuhr, london.timezone, 'western', '24h');
    expect(dhuhrLocal.startsWith('13:') || dhuhrLocal.startsWith('12:')).toBe(true);
  });

  it('provides complete 114-Surah Quran catalog (6236 ayahs) and valid reciter URLs', () => {
    expect(SURAHS.length).toBe(114);
    expect(SURAHS[0].number).toBe(1);
    expect(SURAHS[0].nameEn).toBe('Al-Fatihah');
    expect(SURAHS[113].number).toBe(114);
    expect(SURAHS[113].nameEn).toBe('An-Nas');

    const totalAyahs = SURAHS.reduce((sum, s) => sum + s.ayahCount, 0);
    expect(totalAyahs).toBe(6236);

    expect(QURAN_RECITERS.length).toBeGreaterThanOrEqual(5);
    expect(buildSurahAudioUrl(QURAN_RECITERS[0], 1)).toMatch(/\/001\.mp3$/);
    expect(buildSurahAudioUrl(QURAN_RECITERS[0], 114)).toMatch(/\/114\.mp3$/);
  });
});

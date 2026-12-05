import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ISLAMIC_BOOKS_CATALOG } from '../src/shared/books';
import { DEVELOPER_AVATAR_URL, DEVELOPER_NAME, GITHUB_URL } from '../src/shared/constants';
import { resolveDaytimePeriod } from '../src/shared/daylight';
import { DEFAULT_CITY, DEFAULT_SETTINGS } from '../src/shared/defaults';
import { createDefaultIstighfarStats, PRESET_ISTIGHFAR_PHRASES } from '../src/shared/istighfar';
import { computeUpcomingOccasions } from '../src/shared/occasions';
import { computePrayerTimesForDate } from '../src/shared/prayer';
import { QURAN_RECITERS } from '../src/shared/quran';
import { BUILTIN_WARSH_SURAHS, TAJWEED_RULES, tokenizeTajweedText } from '../src/shared/tajweed-warsh';
import type { AdhanVoice } from '../src/shared/types';

describe('Yusr expanded features (Tajweed, Books, Occasions, Daylight, Istighfar, Muezzins, Developer)', () => {
  it('resolves all 6 reactive time-of-day periods and supports manual preview', () => {
    const today = computePrayerTimesForDate(
      2026,
      6,
      15,
      { lat: DEFAULT_CITY.lat, lng: DEFAULT_CITY.lng },
      DEFAULT_SETTINGS.calculation,
      DEFAULT_CITY.timezone,
    );

    const fajrPlus = new Date(new Date(today.times.fajr).getTime() + 10 * 60_000);
    const sunrisePlus = new Date(new Date(today.times.sunrise).getTime() + 60 * 60_000);
    const dhuhrPlus = new Date(new Date(today.times.dhuhr).getTime() + 30 * 60_000);
    const asrPlus = new Date(new Date(today.times.asr).getTime() + 30 * 60_000);
    const maghribPlus = new Date(new Date(today.times.maghrib).getTime() + 15 * 60_000);
    const ishaPlus = new Date(new Date(today.times.isha).getTime() + 30 * 60_000);

    expect(resolveDaytimePeriod(fajrPlus, today).period).toBe('fajr');
    expect(resolveDaytimePeriod(sunrisePlus, today).period).toBe('sunrise');
    expect(resolveDaytimePeriod(dhuhrPlus, today).period).toBe('dhuhr');
    expect(resolveDaytimePeriod(asrPlus, today).period).toBe('asr');
    expect(resolveDaytimePeriod(maghribPlus, today).period).toBe('maghrib');
    expect(resolveDaytimePeriod(ishaPlus, today).period).toBe('isha');
    expect(resolveDaytimePeriod(dhuhrPlus, today, 'maghrib').period).toBe('maghrib');
  });

  it('computes sorted upcoming Islamic occasions with valid remaining days', () => {
    const occasions = computeUpcomingOccasions(new Date('2026-01-15T12:00:00Z'), 'Africa/Algiers', 0);
    expect(occasions.length).toBeGreaterThanOrEqual(8);

    const ids = new Set(occasions.map((o) => o.id));
    expect(ids.has('ramadan-start')).toBe(true);
    expect(ids.has('eid-al-fitr')).toBe(true);
    expect(ids.has('eid-al-adha')).toBe(true);
    expect(ids.has('arafah')).toBe(true);
    expect(ids.has('laylat-al-qadr')).toBe(true);

    for (let i = 1; i < occasions.length; i++) {
      expect(occasions[i].remainingDays).toBeGreaterThanOrEqual(occasions[i - 1].remainingDays);
      expect(occasions[i].remainingDays).toBeLessThanOrEqual(370);
    }
  });

  it('tokenizes Warsh Tajweed text without losing characters and detects rules', () => {
    const fatiha7 = BUILTIN_WARSH_SURAHS[1].ayahs[6].text;
    const falaq4 = BUILTIN_WARSH_SURAHS[113].ayahs[3].text;
    const segments1 = tokenizeTajweedText(fatiha7);
    const segments2 = tokenizeTajweedText(falaq4);

    expect(segments1.map((s) => s.text).join('')).toBe(fatiha7);
    expect(segments2.map((s) => s.text).join('')).toBe(falaq4);

    const rules1 = new Set(segments1.map((s) => s.rule));
    const rules2 = new Set(segments2.map((s) => s.rule));
    expect(rules1.has('madd')).toBe(true); // الضالين (Madd Lazim)
    expect(rules2.has('ghunnah')).toBe(true); // النفاثات (Noon Mushaddadah)
    expect(TAJWEED_RULES.length).toBe(6);
  });

  it('includes Islamic books catalog, Istighfar presets, Nasser Al-Qatami, and exact developer details', () => {
    expect(ISLAMIC_BOOKS_CATALOG.length).toBeGreaterThanOrEqual(6);
    expect(PRESET_ISTIGHFAR_PHRASES.length).toBeGreaterThanOrEqual(5);

    const defaultStats = createDefaultIstighfarStats('2026-12-05');
    expect(defaultStats.todayTotal).toBe(0);
    expect(defaultStats.activePhraseId).toBe(PRESET_ISTIGHFAR_PHRASES[0].id);

    expect(QURAN_RECITERS.some((r) => r.id === 'qatami' && r.nameEn === 'Nasser Al-Qatami')).toBe(true);

    const manifestPath = path.resolve(process.cwd(), 'assets', 'adhan', 'manifest.json');
    const voices = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
    expect(voices.some((v) => v.id === 'nasser-al-qatami')).toBe(true);
    expect(voices.some((v) => v.id === 'beautiful-cc0')).toBe(true);

    expect(DEVELOPER_NAME).toBe('Dhyaa Latreche');
    expect(GITHUB_URL).toBe('https://github.com/DhyaaLt');
    expect(DEVELOPER_AVATAR_URL).toBe('https://github.com/DhyaaLt.png');
  });
});

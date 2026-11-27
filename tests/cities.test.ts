import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ALGERIAN_WILAYAS } from '../src/shared/defaults';
import { buildCityIndex, normalizeArabic, normalizeLatin, searchCities } from '../src/shared/search';
import type { City } from '../src/shared/types';

const citiesPath = path.resolve(process.cwd(), 'data', 'cities.json');
const cities = JSON.parse(fs.readFileSync(citiesPath, 'utf8')) as City[];
const index = buildCityIndex(cities);

describe('Algerian cities dataset & fuzzy search', () => {
  it('covers all 58 wilayas including the 10 newer wilayas and at least 1,500 places', () => {
    expect(cities.length).toBeGreaterThanOrEqual(1500);
    const capitals = cities.filter((c) => c.isCapital);
    const codes = new Set(capitals.map((c) => c.wilayaCode));
    expect(codes.size).toBe(58);

    for (const w of ALGERIAN_WILAYAS) {
      expect(codes.has(w.code)).toBe(true);
    }

    // Explicitly verify the 10 newer wilayas (49..58)
    for (const code of ['49', '50', '51', '52', '53', '54', '55', '56', '57', '58']) {
      const cap = capitals.find((c) => c.wilayaCode === code);
      expect(cap).toBeDefined();
      expect(cap?.timezone).toBe('Africa/Algiers');
    }
  });

  it('normalizes Arabic alef, ya, ta-marbuta, and diacritics', () => {
    expect(normalizeArabic('أَدْرَار')).toBe('ادرار');
    expect(normalizeArabic('تِيزِي وَزُّو')).toBe('تيزي وزو');
    expect(normalizeArabic('الْمَسِيلَة')).toBe('المسيله');
    expect(normalizeArabic('مُوسَى')).toBe('موسي');
  });

  it('normalizes Latin accents and punctuation', () => {
    expect(normalizeLatin('Béjaïa')).toBe('bejaia');
    expect(normalizeLatin("El M'Ghair")).toBe('el m ghair');
    expect(normalizeLatin('Aïn Témouchent')).toBe('ain temouchent');
  });

  it('finds wilayas and communes in Arabic and Latin queries', () => {
    const arRes = searchCities(index, 'بجايه');
    expect(arRes[0]?.wilayaCode).toBe('06');

    const arDiacritics = searchCities(index, 'قَسَنْطِينَة');
    expect(arDiacritics[0]?.wilayaCode).toBe('25');

    const latAccentInsensitive = searchCities(index, 'bejaia');
    expect(latAccentInsensitive[0]?.wilayaCode).toBe('06');

    const newWilaya = searchCities(index, 'تيميمون');
    expect(newWilaya[0]?.wilayaCode).toBe('49');

    const byCode = searchCities(index, '56');
    expect(byCode[0]?.wilayaLat).toBe('Djanet');
  });
});

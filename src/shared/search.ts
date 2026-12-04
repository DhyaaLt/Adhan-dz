import type { City } from './types';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_REGEX = /\u0640/g;

export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(TATWEEL_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeLatin(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack[j] === needle[i]) i++;
  }
  return i === needle.length;
}

export interface IndexedCity {
  city: City;
  arNorm: string;
  arWilayaNorm: string;
  latNorm: string;
  latWilayaNorm: string;
  countryNorm: string;
  regionNorm: string;
  codeNorm: string;
}

export function buildCityIndex(cities: City[]): IndexedCity[] {
  return cities.map((city) => ({
    city,
    arNorm: normalizeArabic(city.nameAr),
    arWilayaNorm: normalizeArabic(city.wilayaAr),
    latNorm: normalizeLatin(city.nameLat),
    latWilayaNorm: normalizeLatin(city.wilayaLat),
    countryNorm: normalizeLatin(city.country ?? (city.isGlobal ? city.wilayaLat : 'Algeria')),
    regionNorm: normalizeLatin(city.region ?? (city.isGlobal ? 'Global' : 'Algeria')),
    codeNorm: city.wilayaCode.toLowerCase(),
  }));
}

export function searchCities(
  index: IndexedCity[],
  rawQuery: string,
  limit = 60,
  regionFilter = 'all',
): City[] {
  const trimmed = rawQuery.trim();
  const normalizedRegion = regionFilter === 'all' ? '' : normalizeLatin(regionFilter);
  const filteredIndex = normalizedRegion
    ? index.filter((item) => item.regionNorm === normalizedRegion)
    : index;

  if (!trimmed) {
    return [...filteredIndex]
      .sort((a, b) => {
        const aTop = a.city.isCapital || a.city.isGlobal ? 1 : 0;
        const bTop = b.city.isCapital || b.city.isGlobal ? 1 : 0;
        if (aTop !== bTop) return bTop - aTop;
        return (b.city.population ?? 0) - (a.city.population ?? 0);
      })
      .slice(0, limit)
      .map((item) => item.city);
  }

  const qAr = normalizeArabic(trimmed);
  const qLat = normalizeLatin(trimmed);
  const qDigits = trimmed.replace(/\D/g, '');
  const isArabicQuery = /[\u0600-\u06FF]/.test(trimmed);

  const scored: Array<{ city: City; score: number }> = [];

  for (const item of filteredIndex) {
    let score = 0;

    if (qDigits && qDigits.length <= 2 && !item.city.isGlobal && item.codeNorm === qDigits.padStart(2, '0')) {
      score = Math.max(score, item.city.isCapital ? 980 : 620);
    }

    if (isArabicQuery && qAr) {
      if (item.arNorm === qAr) score = Math.max(score, 1000);
      else if (item.arNorm.startsWith(qAr)) score = Math.max(score, 900);
      else if (item.arNorm.split(' ').some((w) => w.startsWith(qAr))) score = Math.max(score, 820);
      else if (item.arNorm.includes(qAr)) score = Math.max(score, 740);
      else if (item.arWilayaNorm === qAr) score = Math.max(score, item.city.isCapital ? 880 : 600);
      else if (item.arWilayaNorm.includes(qAr)) score = Math.max(score, item.city.isCapital ? 720 : 520);
      else if (qAr.length >= 3 && isSubsequence(qAr, item.arNorm)) score = Math.max(score, 400);
    }

    if (!isArabicQuery && qLat) {
      if (item.latNorm === qLat) score = Math.max(score, 1000);
      else if (item.latNorm.startsWith(qLat)) score = Math.max(score, 900);
      else if (item.latNorm.split(' ').some((w) => w.startsWith(qLat))) score = Math.max(score, 820);
      else if (item.latNorm.includes(qLat)) score = Math.max(score, 740);
      else if (item.countryNorm === qLat) score = Math.max(score, 720);
      else if (item.countryNorm.includes(qLat)) score = Math.max(score, 620);
      else if (item.latWilayaNorm === qLat) score = Math.max(score, item.city.isCapital ? 880 : 600);
      else if (item.latWilayaNorm.includes(qLat)) score = Math.max(score, item.city.isCapital ? 720 : 520);
      else if (item.codeNorm === qLat) score = Math.max(score, 580);
      else if (qLat.length >= 3 && isSubsequence(qLat, item.latNorm)) score = Math.max(score, 400);
    }

    if (score > 0) {
      const capBonus = item.city.isCapital ? 35 : item.city.isGlobal ? 20 : 0;
      const popBonus = Math.min(25, Math.log10(Math.max(10, item.city.population ?? 1000)) * 4);
      scored.push({ city: item.city, score: score + capBonus + popBonus });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.city);
}

export function findNearestCity(cities: City[], lat: number, lng: number): City | null {
  if (cities.length === 0) return null;
  let best: City = cities[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of cities) {
    const dLat = c.lat - lat;
    const dLng = c.lng - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { ALGERIAN_WILAYAS, type WilayaMeta } from '../src/shared/defaults';
import { normalizeLatin } from '../src/shared/search';
import type { City } from '../src/shared/types';

const CACHE_DIR = path.resolve(process.cwd(), '.cache', 'geonames');
const OUT_FILE = path.resolve(process.cwd(), 'data', 'cities.json');

const DZ_ZIP_URL = 'https://download.geonames.org/export/dump/DZ.zip';
const ADMIN1_URL = 'https://download.geonames.org/export/dump/admin1CodesASCII.txt';

// Assign communes/towns belonging to the 10 wilayas created in 2019/2021
const NEW_WILAYA_RULES: Array<{
  code: string;
  parentCode: string;
  keywords: string[];
  center: { lat: number; lng: number; radiusDeg: number };
}> = [
  {
    code: '49',
    parentCode: '01',
    keywords: ['timimoun', 'charouine', 'aougrout', 'tinerkouk', 'ouled said', 'deldoul', 'metarfa', 'talmine', 'ouled aissa', 'ksar kaddour'],
    center: { lat: 29.26, lng: 0.23, radiusDeg: 1.4 },
  },
  {
    code: '50',
    parentCode: '01',
    keywords: ['bordj badji mokhtar', 'timiaouine'],
    center: { lat: 21.33, lng: 0.95, radiusDeg: 2.2 },
  },
  {
    code: '51',
    parentCode: '07',
    keywords: ['ouled djellal', 'sidi khaled', 'doucen', 'chaiba', 'besbes', 'ras el miad'],
    center: { lat: 34.43, lng: 5.06, radiusDeg: 0.7 },
  },
  {
    code: '52',
    parentCode: '08',
    keywords: ['beni abbes', 'el ouata', 'kerzaz', 'igli', 'ouled khodeir', 'tamtert', 'timoudi', 'ksabi', 'tabelbala'],
    center: { lat: 30.13, lng: -2.17, radiusDeg: 1.5 },
  },
  {
    code: '53',
    parentCode: '11',
    keywords: ['in salah', 'ain salah', 'foggaret ezzaouia', 'foggaret ezzoua', 'in ghar', 'inghar'],
    center: { lat: 27.19, lng: 2.46, radiusDeg: 1.8 },
  },
  {
    code: '54',
    parentCode: '11',
    keywords: ['in guezzam', 'ain guezzam', 'tin zaouatine', 'tinzaouaten'],
    center: { lat: 19.57, lng: 5.77, radiusDeg: 2.2 },
  },
  {
    code: '55',
    parentCode: '30',
    keywords: ['touggourt', 'temacine', 'megarine', 'nezla', 'tebesbest', 'zaouia el abidia', 'taibet', 'el hadjira', 'el allia', 'blidet amor', 'benaceur', 'm naguer', 'sidi slimane'],
    center: { lat: 33.11, lng: 6.06, radiusDeg: 0.8 },
  },
  {
    code: '56',
    parentCode: '33',
    keywords: ['djanet', 'bordj el haoues', 'bordj el haouas'],
    center: { lat: 24.55, lng: 9.48, radiusDeg: 2.2 },
  },
  {
    code: '57',
    parentCode: '39',
    keywords: ['el mghair', 'el m ghair', 'el meghaier', 'djamaa', 'sidi amrane', 'still', 'oued el alenda', 'mrara', 'tinedla', 'sidi khelil', 'oum touyour'],
    center: { lat: 33.95, lng: 5.92, radiusDeg: 0.7 },
  },
  {
    code: '58',
    parentCode: '47',
    keywords: ['el meniaa', 'el menia', 'el golea', 'hassi fehal', 'hassi gara'],
    center: { lat: 30.58, lng: 2.88, radiusDeg: 1.5 },
  },
];

// Fallback Latin-to-Arabic transliteration for communes lacking an Arabic alternatename in GeoNames
const WORD_MAP: Record<string, string> = {
  ain: 'عين',
  oued: 'وادي',
  sidi: 'سيدي',
  beni: 'بني',
  ouled: 'أولاد',
  bordj: 'برج',
  hassi: 'حاسي',
  bou: 'بو',
  dar: 'دار',
  bir: 'بئر',
  ksar: 'قصر',
  ras: 'رأس',
  tizi: 'تيزي',
  mechria: 'مشرية',
  el: 'ال',
  al: 'ال',
  ben: 'بن',
  bab: 'باب',
  hammam: 'حمام',
  djebel: 'جبل',
  draa: 'ذراع',
  kef: 'كاف',
  souk: 'سوق',
  sebkha: 'سبخة',
  chott: 'شط',
  tafraoui: 'طفراوي',
  larbaa: 'الأربعاء',
  khemis: 'خميس',
  had: 'حد',
  tleta: 'ثلاثاء',
  sebt: 'سبت',
  djemaa: 'جمعة',
  merdja: 'مرجة',
  meftah: 'مفتاح',
  koudiat: 'كدية',
  moulay: 'مولاي',
  hadj: 'حاج',
  ali: 'علي',
  omar: 'عمر',
  ahmed: 'أحمد',
  mohamed: 'محمد',
  mohammed: 'محمد',
  yahia: 'يحيى',
  aissa: 'عيسى',
  moussa: 'موسى',
  brahim: 'براهيم',
  khaled: 'خالد',
  salah: 'صالح',
  mansour: 'منصور',
  beida: 'بيضاء',
  kbira: 'كبيرة',
  sghira: 'صغيرة',
  gharbi: 'غربي',
  chergui: 'شرقي',
  cedra: 'سدرة',
  zitouna: 'زيتونة',
  tine: 'تين',
  in: 'إن',
  taghit: 'تاغيت',
  kerzaz: 'كرزاز',
  reggane: 'رقان',
  aoulef: 'أولف',
};

function latinToArabicFallback(latin: string): string {
  const tokens = normalizeLatin(latin).split(' ').filter(Boolean);
  const mapped = tokens.map((token) => {
    if (WORD_MAP[token]) return WORD_MAP[token];
    let out = token
      .replace(/ou/g, 'و')
      .replace(/ch/g, 'ش')
      .replace(/kh/g, 'خ')
      .replace(/gh/g, 'غ')
      .replace(/dj/g, 'ج')
      .replace(/th/g, 'ث')
      .replace(/dh/g, 'ذ')
      .replace(/a/g, 'ا')
      .replace(/b/g, 'ب')
      .replace(/c/g, 'ك')
      .replace(/d/g, 'د')
      .replace(/e/g, '')
      .replace(/f/g, 'ف')
      .replace(/g/g, 'ق')
      .replace(/h/g, 'ه')
      .replace(/i/g, 'ي')
      .replace(/j/g, 'ج')
      .replace(/k/g, 'ك')
      .replace(/l/g, 'ل')
      .replace(/m/g, 'م')
      .replace(/n/g, 'ن')
      .replace(/o/g, 'و')
      .replace(/p/g, 'ب')
      .replace(/q/g, 'ق')
      .replace(/r/g, 'ر')
      .replace(/s/g, 'س')
      .replace(/t/g, 'ت')
      .replace(/u/g, 'و')
      .replace(/v/g, 'ف')
      .replace(/w/g, 'و')
      .replace(/x/g, 'كس')
      .replace(/y/g, 'ي')
      .replace(/z/g, 'ز');
    if (!out) out = token;
    return out;
  });
  return mapped.join(' ').replace(/ال /g, 'ال').trim();
}

function pickArabicAltName(alternatenames: string): string | null {
  if (!alternatenames) return null;
  const parts = alternatenames.split(',').map((s) => s.trim()).filter(Boolean);
  const arabicParts = parts.filter((p) => /[\u0600-\u06FF]/.test(p) && !/[^\u0600-\u06FF\s\-']/g.test(p));
  if (arabicParts.length === 0) return null;
  // Prefer shorter, cleaner Arabic names without prefixes like "ولاية" or "بلدية" if a clean city name exists
  arabicParts.sort((a, b) => a.length - b.length);
  return arabicParts[0];
}

function extractZipEntry(zipBuffer: Buffer, targetFileName: string): Buffer {
  // Scan End of Central Directory (0x06054b50) for reliable central directory offsets & sizes
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65557); i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: EOCD not found');
  }
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (zipBuffer.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const compression = zipBuffer.readUInt16LE(cdOffset + 10);
    const compSize = zipBuffer.readUInt32LE(cdOffset + 20);
    const nameLen = zipBuffer.readUInt16LE(cdOffset + 28);
    const extraLen = zipBuffer.readUInt16LE(cdOffset + 30);
    const commentLen = zipBuffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cdOffset + 42);
    const name = zipBuffer.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');

    if (name === targetFileName) {
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = zipBuffer.subarray(dataStart, dataStart + compSize);
      if (compression === 0) return compressedData;
      if (compression === 8) return zlib.inflateRawSync(compressedData);
      throw new Error(`Unsupported ZIP compression method ${compression}`);
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Entry ${targetFileName} not found in ZIP archive`);
}

async function ensureDownload(url: string, destPath: string): Promise<Buffer> {
  if (fs.existsSync(destPath)) {
    return fs.readFileSync(destPath);
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  console.log(`Downloading ${url}...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return buf;
}

function resolveWilayaForPlace(
  admin1Code: string,
  nameLat: string,
  lat: number,
  lng: number,
  wilayaByCode: Map<string, WilayaMeta>,
): WilayaMeta {
  const normName = normalizeLatin(nameLat);

  // Check if place belongs to one of the 10 newer wilayas
  for (const rule of NEW_WILAYA_RULES) {
    const matchesKeyword = rule.keywords.some((kw) => normName === kw || normName.includes(kw));
    const dLat = lat - rule.center.lat;
    const dLng = lng - rule.center.lng;
    const nearCenter = Math.hypot(dLat, dLng) <= rule.center.radiusDeg;
    if ((admin1Code === rule.parentCode || admin1Code === rule.code) && (matchesKeyword || nearCenter)) {
      const target = wilayaByCode.get(rule.code);
      if (target) return target;
    }
  }

  const normalizedCode = admin1Code.padStart(2, '0');
  const direct = wilayaByCode.get(normalizedCode);
  if (direct) return direct;

  // Nearest wilaya fallback if GeoNames admin1 is missing/00
  let best = ALGERIAN_WILAYAS[15]; // Algiers fallback
  let bestDist = Number.POSITIVE_INFINITY;
  for (const w of ALGERIAN_WILAYAS) {
    const d = Math.hypot(w.lat - lat, w.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best;
}

async function main() {
  const zipPath = path.join(CACHE_DIR, 'DZ.zip');
  const admin1Path = path.join(CACHE_DIR, 'admin1CodesASCII.txt');

  const zipBuf = await ensureDownload(DZ_ZIP_URL, zipPath);
  await ensureDownload(ADMIN1_URL, admin1Path);

  const dzTxtBuf = extractZipEntry(zipBuf, 'DZ.txt');
  const lines = dzTxtBuf.toString('utf8').split(/\r?\n/);

  const wilayaByCode = new Map<string, WilayaMeta>(ALGERIAN_WILAYAS.map((w) => [w.code, w]));
  const cities: City[] = [];
  const seenKeys = new Set<string>();

  // 1. Seed all 58 wilaya capitals explicitly first so exact names/codes/capitals are guaranteed
  for (const w of ALGERIAN_WILAYAS) {
    const id = `dz-${w.code}-${normalizeLatin(w.nameLat).replace(/\s+/g, '-')}`;
    cities.push({
      id,
      nameAr: w.nameAr,
      nameLat: w.nameLat,
      wilayaCode: w.code,
      wilayaAr: w.nameAr,
      wilayaLat: w.nameLat,
      lat: Number(w.lat.toFixed(4)),
      lng: Number(w.lng.toFixed(4)),
      timezone: 'Africa/Algiers',
      population: w.code === '16' ? 2988145 : undefined,
      isCapital: true,
    });
    seenKeys.add(`${w.code}:${normalizeLatin(w.nameLat)}`);
  }

  // 2. Parse all GeoNames DZ populated places (featureClass === 'P') + ADM3 seats
  for (const line of lines) {
    if (!line) continue;
    const cols = line.split('\t');
    if (cols.length < 18) continue;

    const geonameId = cols[0];
    const rawName = cols[1]?.trim();
    const asciiName = cols[2]?.trim() || rawName;
    const altNames = cols[3] ?? '';
    const lat = Number(cols[4]);
    const lng = Number(cols[5]);
    const featureClass = cols[6];
    const featureCode = cols[7];
    const admin1Code = cols[10]?.trim() || '';
    const population = Number(cols[14]) || 0;
    const timezone = cols[17]?.trim() || 'Africa/Algiers';

    if (!rawName || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (featureClass !== 'P') continue;
    if (featureCode === 'PPLQ' || featureCode === 'PPLH') continue; // skip abandoned/historical

    const wilaya = resolveWilayaForPlace(admin1Code, asciiName, lat, lng, wilayaByCode);
    const normLat = normalizeLatin(rawName);
    if (!normLat) continue;

    // Avoid duplicating the wilaya capital if it matches the seeded entry
    const dedupeKey = `${wilaya.code}:${normLat}`;
    if (seenKeys.has(dedupeKey)) {
      // Update population on capital if GeoNames provides a better one
      const existing = cities.find((c) => c.wilayaCode === wilaya.code && normalizeLatin(c.nameLat) === normLat);
      if (existing && population > (existing.population ?? 0)) {
        existing.population = population;
      }
      continue;
    }

    // Also skip very close duplicate names within 0.01 deg
    const coordKey = `${normLat}:${lat.toFixed(2)}:${lng.toFixed(2)}`;
    if (seenKeys.has(coordKey)) continue;

    const arAlt = pickArabicAltName(altNames);
    const nameAr = arAlt ?? latinToArabicFallback(rawName);

    seenKeys.add(dedupeKey);
    seenKeys.add(coordKey);

    cities.push({
      id: `gn-${geonameId}`,
      nameAr,
      nameLat: rawName,
      wilayaCode: wilaya.code,
      wilayaAr: wilaya.nameAr,
      wilayaLat: wilaya.nameLat,
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
      timezone: timezone || 'Africa/Algiers',
      population: population > 0 ? population : undefined,
      isCapital: false,
    });
  }

  // Sort: capitals first, then by wilayaCode, then population descending, then Latin name
  cities.sort((a, b) => {
    if (Boolean(a.isCapital) !== Boolean(b.isCapital)) return a.isCapital ? -1 : 1;
    if (a.wilayaCode !== b.wilayaCode) return a.wilayaCode.localeCompare(b.wilayaCode);
    const popDiff = (b.population ?? 0) - (a.population ?? 0);
    if (popDiff !== 0) return popDiff;
    return a.nameLat.localeCompare(b.nameLat);
  });

  // Assertions required by spec
  const capitals = cities.filter((c) => c.isCapital);
  const capitalWilayas = new Set(capitals.map((c) => c.wilayaCode));
  assert.equal(capitalWilayas.size, 58, `Expected all 58 wilaya capitals, got ${capitalWilayas.size}`);
  for (const w of ALGERIAN_WILAYAS) {
    assert.ok(capitalWilayas.has(w.code), `Missing wilaya capital for ${w.code} ${w.nameLat}`);
  }
  assert.ok(cities.length >= 1500, `Expected at least 1,500 Algerian cities/communes, got ${cities.length}`);

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(cities, null, 0), 'utf8');
  console.log(`Successfully wrote ${cities.length} Algerian cities across ${capitalWilayas.size} wilayas to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

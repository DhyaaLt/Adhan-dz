import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
  SunnahTimes,
} from 'adhan';
import { formatDigits } from './i18n';
import type {
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  DigitStyle,
  ObligatoryPrayerName,
  PrayerName,
  TimeFormat,
} from './types';

export const ALGIERS_TZ = 'Africa/Algiers';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getCachedFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = formatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, fmt);
  }
  return fmt;
}

const HIJRI_MONTHS_AR = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الثاني',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
];

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  'Sha’ban',
  'Ramadan',
  'Shawwal',
  'Dhu al-Qi’dah',
  'Dhu al-Hijjah',
];

export function resolveSafeTimezone(timezone?: string | null): string {
  const candidate = timezone?.trim();
  if (!candidate) return ALGIERS_TZ;
  try {
    getCachedFormatter('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return ALGIERS_TZ;
  }
}

export function getDatePartsInTimezone(
  date: Date,
  timezone: string = ALGIERS_TZ,
): {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Sun, 5 = Fri
  dateKey: string;
} {
  const safeTz = resolveSafeTimezone(timezone);
  const parts = getCachedFormatter('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = weekdayMap[weekdayStr] ?? 1;
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, weekday, dateKey };
}

export function getAlgiersDateParts(date: Date) {
  return getDatePartsInTimezone(date, ALGIERS_TZ);
}

export function buildCalculationParameters(calc: AppSettings['calculation']): CalculationParameters {
  let params: CalculationParameters;
  switch (calc.method) {
    case 'mwl':
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 'isna':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'umm_al_qura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'moonsighting':
      params = CalculationMethod.MoonsightingCommittee();
      break;
    case 'dubai':
      params = CalculationMethod.Dubai();
      break;
    case 'qatar':
      params = CalculationMethod.Qatar();
      break;
    case 'kuwait':
      params = CalculationMethod.Kuwait();
      break;
    case 'singapore':
      params = CalculationMethod.Singapore();
      break;
    case 'turkey':
      params = CalculationMethod.Turkey();
      break;
    case 'tehran':
      params = CalculationMethod.Tehran();
      break;
    case 'algeria':
      params = new CalculationParameters('Other', 18, 17);
      break;
    case 'custom':
    default:
      params = new CalculationParameters('Other', calc.fajrAngle, calc.ishaAngle);
      break;
  }

  params.madhab = calc.asrSchool === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;

  if (calc.highLatitudeRule === 'middle_of_the_night') {
    params.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight;
  } else if (calc.highLatitudeRule === 'seventh_of_the_night') {
    params.highLatitudeRule = HighLatitudeRule.SeventhOfTheNight;
  } else if (calc.highLatitudeRule === 'twilight_angle') {
    params.highLatitudeRule = HighLatitudeRule.TwilightAngle;
  } else {
    params.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight;
  }

  params.adjustments.fajr = calc.offsets.fajr;
  params.adjustments.sunrise = calc.offsets.sunrise;
  params.adjustments.dhuhr = calc.offsets.dhuhr;
  params.adjustments.asr = calc.offsets.asr;
  params.adjustments.maghrib = calc.offsets.maghrib;
  params.adjustments.isha = calc.offsets.isha;

  return params;
}

export function computeHijriDate(
  year: number,
  month: number,
  day: number,
  adjustmentDays: number,
): ComputedPrayerTimes['hijri'] {
  const noonUtc = new Date(Date.UTC(year, month - 1, day + adjustmentDays, 12, 0, 0));
  const weekday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();

  let hDay = 1;
  let hMonth = 1;
  let hYear = 1448;

  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(noonUtc);
    hDay = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
    hMonth = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
    hYear = Number(parts.find((p) => p.type === 'year')?.value ?? '1448');
  } catch {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(noonUtc);
    hDay = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
    hMonth = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
    hYear = Number(parts.find((p) => p.type === 'year')?.value ?? '1448');
  }

  const mIdx = Math.max(0, Math.min(11, hMonth - 1));
  return {
    day: hDay,
    month: hMonth,
    year: hYear,
    monthNameEn: HIJRI_MONTHS_EN[mIdx],
    monthNameAr: HIJRI_MONTHS_AR[mIdx],
    isRamadan: hMonth === 9,
    isFriday: weekday === 5,
  };
}

export function computePrayerTimesForDate(
  year: number,
  month: number,
  day: number,
  coords: { lat: number; lng: number },
  calc: AppSettings['calculation'],
  timezone: string = ALGIERS_TZ,
): ComputedPrayerTimes {
  const safeTz = resolveSafeTimezone(timezone);
  const adhanCoords = new Coordinates(coords.lat, coords.lng);
  const params = buildCalculationParameters(calc);
  const solarDate = new Date(year, month - 1, day, 12, 0, 0);
  const pt = new PrayerTimes(adhanCoords, solarDate, params);
  const sunnah = new SunnahTimes(pt);

  const imsakMs = pt.fajr.getTime() - Math.max(0, calc.imsakOffsetMinutes) * 60_000;
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

  const gregorianFormatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(noonUtc);

  return {
    dateKey,
    timezone: safeTz,
    gregorianFormatted,
    hijri: computeHijriDate(year, month, day, calc.hijriAdjustment),
    times: {
      imsak: new Date(imsakMs).toISOString(),
      fajr: pt.fajr.toISOString(),
      sunrise: pt.sunrise.toISOString(),
      dhuhr: pt.dhuhr.toISOString(),
      asr: pt.asr.toISOString(),
      maghrib: pt.maghrib.toISOString(),
      isha: pt.isha.toISOString(),
      midnight: sunnah.middleOfTheNight.toISOString(),
      lastThird: sunnah.lastThirdOfTheNight.toISOString(),
    },
  };
}

export function computeTodayAndTomorrow(
  now: Date,
  coords: { lat: number; lng: number },
  calc: AppSettings['calculation'],
  timezone: string = ALGIERS_TZ,
): { today: ComputedPrayerTimes; tomorrow: ComputedPrayerTimes } {
  const safeTz = resolveSafeTimezone(timezone);
  const parts = getDatePartsInTimezone(now, safeTz);
  const today = computePrayerTimesForDate(parts.year, parts.month, parts.day, coords, calc, safeTz);
  const nextDayUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 12, 0, 0));
  const tomorrow = computePrayerTimesForDate(
    nextDayUtc.getUTCFullYear(),
    nextDayUtc.getUTCMonth() + 1,
    nextDayUtc.getUTCDate(),
    coords,
    calc,
    safeTz,
  );
  return { today, tomorrow };
}

export function computeMonthlyTimetable(
  year: number,
  month: number,
  coords: { lat: number; lng: number },
  calc: AppSettings['calculation'],
  timezone: string = ALGIERS_TZ,
): ComputedPrayerTimes[] {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const rows: ComputedPrayerTimes[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    rows.push(computePrayerTimesForDate(year, month, d, coords, calc, timezone));
  }
  return rows;
}

export function formatTimeInZone(
  iso: string,
  timezone: string = ALGIERS_TZ,
  digitStyle: DigitStyle = 'western',
  timeFormat: TimeFormat = '24h',
): string {
  const safeTz = resolveSafeTimezone(timezone);
  const formatted = new Intl.DateTimeFormat(timeFormat === '12h' ? 'en-US' : 'en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  }).format(new Date(iso));
  return formatDigits(formatted, digitStyle);
}

export function formatClockInZone(
  date: Date,
  timezone: string = ALGIERS_TZ,
  digitStyle: DigitStyle = 'western',
  timeFormat: TimeFormat = '24h',
  showSeconds = true,
): string {
  const safeTz = resolveSafeTimezone(timezone);
  const formatted = new Intl.DateTimeFormat(timeFormat === '12h' ? 'en-US' : 'en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    second: showSeconds ? '2-digit' : undefined,
    hour12: timeFormat === '12h',
  }).format(date);
  return formatDigits(formatted, digitStyle);
}

export function formatTimeAlgiers(iso: string, digitStyle: DigitStyle = 'western'): string {
  return formatTimeInZone(iso, ALGIERS_TZ, digitStyle, '24h');
}

export function formatDuration(
  ms: number,
  showSeconds: boolean,
  digitStyle: DigitStyle = 'western',
): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  const raw = showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  return formatDigits(raw, digitStyle);
}

export function getActiveCoordinates(settings: AppSettings, city: City): { lat: number; lng: number } {
  if (
    settings.location.useCustomCoords &&
    settings.location.customLat !== null &&
    settings.location.customLng !== null
  ) {
    return { lat: settings.location.customLat, lng: settings.location.customLng };
  }
  return { lat: city.lat, lng: city.lng };
}

export function getActiveTimezone(settings: AppSettings, city: City): string {
  if (settings.location.useCustomCoords && settings.location.customTimezone) {
    return resolveSafeTimezone(settings.location.customTimezone);
  }
  return resolveSafeTimezone(city.timezone);
}

export function computeCountdownState(
  now: Date,
  today: ComputedPrayerTimes,
  tomorrow: ComputedPrayerTimes,
  settings: AppSettings,
  isSuppressedByAdhan: boolean,
  iqamaTarget: { prayer: ObligatoryPrayerName; endMs: number; totalMs: number } | null = null,
): CountdownState {
  const nowMs = now.getTime();
  const ordered: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const timeline: Array<{ name: PrayerName; ms: number; iso: string }> = [];

  for (const name of ordered) {
    const iso = today.times[name];
    timeline.push({ name, ms: new Date(iso).getTime(), iso });
  }
  for (const name of ordered) {
    const iso = tomorrow.times[name];
    timeline.push({ name, ms: new Date(iso).getTime(), iso });
  }

  let nextIdx = timeline.findIndex((item) => item.ms > nowMs);
  if (nextIdx === -1) nextIdx = timeline.length - 1;
  const next = timeline[nextIdx];
  const prev =
    nextIdx > 0
      ? timeline[nextIdx - 1]
      : {
          name: 'isha' as PrayerName,
          ms: new Date(today.times.fajr).getTime() - 6 * 3600_000,
          iso: new Date(new Date(today.times.fajr).getTime() - 6 * 3600_000).toISOString(),
        };

  const totalSpan = Math.max(1, next.ms - prev.ms);
  const remainingMs = Math.max(0, next.ms - nowMs);
  const progress = Math.max(0, Math.min(1, (nowMs - prev.ms) / totalSpan));

  const amberMs = settings.notches.floating.amberThresholdMinutes * 60_000;
  const pulseMs = settings.notches.floating.pulseThresholdMinutes * 60_000;

  let ramadan: CountdownState['ramadan'] = null;
  if (today.hijri.isRamadan) {
    const imsakMs = new Date(today.times.imsak).getTime();
    const maghribMs = new Date(today.times.maghrib).getTime();
    const tomorrowImsakMs = new Date(tomorrow.times.imsak).getTime();
    if (nowMs < imsakMs) {
      ramadan = { isRamadan: true, nextEvent: 'imsak', remainingMs: imsakMs - nowMs };
    } else if (nowMs < maghribMs) {
      ramadan = { isRamadan: true, nextEvent: 'iftar', remainingMs: maghribMs - nowMs };
    } else {
      ramadan = { isRamadan: true, nextEvent: 'imsak', remainingMs: Math.max(0, tomorrowImsakMs - nowMs) };
    }
  }

  const iqamaActive =
    iqamaTarget && iqamaTarget.endMs > nowMs
      ? {
          prayer: iqamaTarget.prayer,
          remainingMs: iqamaTarget.endMs - nowMs,
          totalMs: iqamaTarget.totalMs,
        }
      : null;

  return {
    nowIso: now.toISOString(),
    nextPrayer: next.name,
    previousPrayer: prev.name,
    nextPrayerTimeIso: next.iso,
    previousPrayerTimeIso: prev.iso,
    remainingMs,
    progress,
    isAmber: remainingMs <= amberMs,
    isPulse: remainingMs <= pulseMs,
    isSuppressedByAdhan,
    iqamaActive,
    ramadan,
  };
}

import type { ComputedPrayerTimes, DaytimePeriod } from './types';

export interface DaytimeAtmosphere {
  period: DaytimePeriod;
  labelEn: string;
  labelAr: string;
  darkBackground: string;
  lightBackground: string;
  darkAccentGlow: string;
  lightAccentGlow: string;
  showStars: boolean;
  solarProgress: number; // 0..1 across daylight or night arc
}

export const DAYTIME_ATMOSPHERES: Record<DaytimePeriod, Omit<DaytimeAtmosphere, 'solarProgress'>> = {
  fajr: {
    period: 'fajr',
    labelEn: 'Fajr Dawn',
    labelAr: 'وقت الفجر',
    darkBackground:
      'radial-gradient(120% 70% at 50% 0%, rgba(148, 163, 184, 0.16) 0%, rgba(15, 23, 42, 0.25) 45%, #050505 85%)',
    lightBackground:
      'radial-gradient(120% 70% at 50% 0%, rgba(148, 163, 184, 0.22) 0%, rgba(241, 245, 249, 0.9) 55%, #f6f6f7 100%)',
    darkAccentGlow: 'rgba(203, 213, 225, 0.18)',
    lightAccentGlow: 'rgba(15, 23, 42, 0.08)',
    showStars: true,
  },
  sunrise: {
    period: 'sunrise',
    labelEn: 'Sunrise & Duha',
    labelAr: 'الشروق والضحى',
    darkBackground:
      'radial-gradient(120% 65% at 50% 0%, rgba(226, 232, 240, 0.17) 0%, rgba(24, 24, 27, 0.3) 50%, #050505 90%)',
    lightBackground:
      'radial-gradient(120% 65% at 50% 0%, rgba(228, 228, 231, 0.55) 0%, #fafafa 60%, #f4f4f5 100%)',
    darkAccentGlow: 'rgba(244, 244, 245, 0.16)',
    lightAccentGlow: 'rgba(24, 24, 27, 0.07)',
    showStars: false,
  },
  dhuhr: {
    period: 'dhuhr',
    labelEn: 'Midday Zenith',
    labelAr: 'وقت الظهر',
    darkBackground:
      'radial-gradient(110% 60% at 50% -10%, rgba(255, 255, 255, 0.14) 0%, rgba(24, 24, 27, 0.2) 55%, #050505 95%)',
    lightBackground:
      'radial-gradient(110% 60% at 50% -10%, rgba(255, 255, 255, 1) 0%, #f4f4f5 65%, #ededef 100%)',
    darkAccentGlow: 'rgba(255, 255, 255, 0.15)',
    lightAccentGlow: 'rgba(9, 9, 11, 0.06)',
    showStars: false,
  },
  asr: {
    period: 'asr',
    labelEn: 'Late Afternoon',
    labelAr: 'وقت العصر',
    darkBackground:
      'radial-gradient(120% 70% at 65% 0%, rgba(214, 211, 209, 0.15) 0%, rgba(28, 25, 23, 0.25) 50%, #050505 92%)',
    lightBackground:
      'radial-gradient(120% 70% at 65% 0%, rgba(214, 211, 209, 0.4) 0%, #f5f5f4 60%, #efeeee 100%)',
    darkAccentGlow: 'rgba(214, 211, 209, 0.14)',
    lightAccentGlow: 'rgba(41, 37, 36, 0.08)',
    showStars: false,
  },
  maghrib: {
    period: 'maghrib',
    labelEn: 'Maghrib Dusk',
    labelAr: 'غروب المغرب',
    darkBackground:
      'radial-gradient(130% 75% at 50% 8%, rgba(161, 161, 170, 0.18) 0%, rgba(24, 24, 27, 0.35) 52%, #040406 90%)',
    lightBackground:
      'radial-gradient(130% 75% at 50% 8%, rgba(161, 161, 170, 0.35) 0%, #f4f4f5 60%, #e4e4e7 100%)',
    darkAccentGlow: 'rgba(212, 212, 216, 0.16)',
    lightAccentGlow: 'rgba(24, 24, 27, 0.09)',
    showStars: true,
  },
  isha: {
    period: 'isha',
    labelEn: 'Night Sky',
    labelAr: 'سكون الليل',
    darkBackground:
      'radial-gradient(120% 75% at 50% 0%, rgba(63, 63, 70, 0.14) 0%, #040406 55%, #020203 100%)',
    lightBackground:
      'radial-gradient(120% 75% at 50% 0%, rgba(212, 212, 216, 0.45) 0%, #f1f1f4 60%, #e7e7eb 100%)',
    darkAccentGlow: 'rgba(161, 161, 170, 0.12)',
    lightAccentGlow: 'rgba(9, 9, 11, 0.08)',
    showStars: true,
  },
};

export function resolveDaytimePeriod(
  now: Date,
  today: ComputedPrayerTimes | null,
  previewOverride: DaytimePeriod | 'auto' = 'auto',
): DaytimeAtmosphere {
  if (previewOverride !== 'auto') {
    return {
      ...DAYTIME_ATMOSPHERES[previewOverride],
      solarProgress: 0.5,
    };
  }

  if (!today) {
    const h = now.getHours();
    let period: DaytimePeriod = 'isha';
    if (h >= 4 && h < 6) period = 'fajr';
    else if (h >= 6 && h < 12) period = 'sunrise';
    else if (h >= 12 && h < 15) period = 'dhuhr';
    else if (h >= 15 && h < 18) period = 'asr';
    else if (h >= 18 && h < 20) period = 'maghrib';
    return { ...DAYTIME_ATMOSPHERES[period], solarProgress: 0.5 };
  }

  const nowMs = now.getTime();
  const fajrMs = new Date(today.times.fajr).getTime();
  const sunriseMs = new Date(today.times.sunrise).getTime();
  const dhuhrMs = new Date(today.times.dhuhr).getTime();
  const asrMs = new Date(today.times.asr).getTime();
  const maghribMs = new Date(today.times.maghrib).getTime();
  const ishaMs = new Date(today.times.isha).getTime();

  let period: DaytimePeriod = 'isha';
  let spanStart = ishaMs;
  let spanEnd = ishaMs + 8 * 3_600_000;

  if (nowMs >= fajrMs && nowMs < sunriseMs) {
    period = 'fajr';
    spanStart = fajrMs;
    spanEnd = sunriseMs;
  } else if (nowMs >= sunriseMs && nowMs < dhuhrMs) {
    period = 'sunrise';
    spanStart = sunriseMs;
    spanEnd = dhuhrMs;
  } else if (nowMs >= dhuhrMs && nowMs < asrMs) {
    period = 'dhuhr';
    spanStart = dhuhrMs;
    spanEnd = asrMs;
  } else if (nowMs >= asrMs && nowMs < maghribMs) {
    period = 'asr';
    spanStart = asrMs;
    spanEnd = maghribMs;
  } else if (nowMs >= maghribMs && nowMs < ishaMs) {
    period = 'maghrib';
    spanStart = maghribMs;
    spanEnd = ishaMs;
  } else if (nowMs < fajrMs) {
    period = 'isha';
    spanStart = fajrMs - 8 * 3_600_000;
    spanEnd = fajrMs;
  }

  const denom = Math.max(1, spanEnd - spanStart);
  const solarProgress = Math.max(0, Math.min(1, (nowMs - spanStart) / denom));
  return {
    ...DAYTIME_ATMOSPHERES[period],
    solarProgress,
  };
}

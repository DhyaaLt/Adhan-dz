export type Language = 'ar' | 'fr' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';
export type DigitStyle = 'western' | 'arabic';

export type PrayerName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ObligatoryPrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type CalculationMethodId =
  | 'algeria'
  | 'mwl'
  | 'egyptian'
  | 'umm_al_qura'
  | 'karachi'
  | 'isna'
  | 'custom';

export type HighLatitudeRuleId = 'none' | 'middle_of_the_night' | 'seventh_of_the_night' | 'twilight_angle';
export type AsrSchool = 'standard' | 'hanafi';

export interface City {
  id: string;
  nameAr: string;
  nameLat: string;
  wilayaCode: string; // "01" .. "58"
  wilayaAr: string;
  wilayaLat: string;
  lat: number;
  lng: number;
  timezone: string;
  population?: number;
  isCapital?: boolean;
}

export interface PrayerOffsets {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export interface PrayerEnabledMap {
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
}

export interface IqamaOffsets {
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export type AdhanPlayMode = 'full' | 'takbeer' | 'beep';

export type AdhkarCategory =
  | 'after_adhan'
  | 'morning'
  | 'evening'
  | 'post_prayer'
  | 'tasbih_istighfar'
  | 'friday'
  | 'sleep'
  | 'wakeup'
  | 'quran_duas'
  | 'prophetic_duas'
  | 'ramadan';

export interface AdhkarItem {
  id: string;
  category: AdhkarCategory;
  textAr: string;
  source: string;
  repetitions: number;
  textFr?: string;
  textEn?: string;
  uncertain?: boolean;
}

export interface AdhanVoice {
  id: string;
  nameAr: string;
  nameFr: string;
  nameEn: string;
  muezzin: string;
  file: string; // relative to assets/adhan or absolute userData path
  isCustom?: boolean;
  isFajrRecommended?: boolean;
  mode: AdhanPlayMode;
  license: string;
  sourceUrl?: string;
}

export type FloatingMode = 'attached' | 'floating';
export type FloatingSize = 'S' | 'M' | 'L';

export interface MonitorPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  general: {
    language: Language;
    theme: ThemeMode;
    digitStyle: DigitStyle;
    autoStart: boolean;
    startMinimized: boolean;
    minimizeToTray: boolean;
    autoUpdateEnabled: boolean;
  };
  location: {
    cityId: string;
    customLat: number | null;
    customLng: number | null;
    customNameAr: string;
    customNameLat: string;
    useCustomCoords: boolean;
  };
  calculation: {
    method: CalculationMethodId;
    fajrAngle: number;
    ishaAngle: number;
    asrSchool: AsrSchool;
    highLatitudeRule: HighLatitudeRuleId;
    offsets: PrayerOffsets;
    imsakOffsetMinutes: number;
    showOptionalTimes: boolean;
    hijriAdjustment: number; // -2 .. +2
  };
  adhan: {
    enabledPrayers: PrayerEnabledMap;
    voiceId: string;
    fajrVoiceId: string;
    mode: AdhanPlayMode;
    volume: number; // 0 .. 1
    fadeInSeconds: number;
    preAdhanMinutes: number; // 0 = off
    iqamaEnabled: boolean;
    iqamaMinutes: IqamaOffsets;
    duaDurationSeconds: number; // ~60s
  };
  adhkar: {
    enabled: boolean;
    intervalMinutes: 15 | 30 | 60 | 120;
    order: 'random' | 'sequential';
    displaySeconds: number; // 10..20
    playSoftSound: boolean;
    quietHoursEnabled: boolean;
    quietStart: string; // "23:00"
    quietEnd: string; // "05:00"
    aroundAdhanQuietMinutes: number;
    sleepTime: string; // "22:30"
    wakeupTime: string; // "06:00"
    enabledCategories: Record<AdhkarCategory, boolean>;
  };
  notches: {
    monitorId: number | null;
    hideOverFullscreen: boolean;
    adhanNotchEnabled: boolean;
    floating: {
      enabled: boolean; // OFF by default
      mode: FloatingMode;
      showSeconds: boolean;
      size: FloatingSize;
      opacity: number; // 0.5 .. 1
      theme: 'auto' | 'dark' | 'light';
      clickThroughLock: boolean;
      amberThresholdMinutes: number; // default 15
      pulseThresholdMinutes: number; // default 5
      positionsByMonitor: Record<string, MonitorPosition>;
      hiddenUntilTimestamp: number | null;
    };
  };
}

export interface ComputedPrayerTimes {
  dateKey: string; // YYYY-MM-DD in Africa/Algiers
  gregorianFormatted: Record<Language, string>;
  hijri: {
    day: number;
    month: number;
    year: number;
    monthNameAr: string;
    monthNameFr: string;
    monthNameEn: string;
    isRamadan: boolean;
    isFriday: boolean;
  };
  times: {
    imsak: string; // ISO
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
    midnight: string;
    lastThird: string;
  };
}

export interface CountdownState {
  nowIso: string;
  nextPrayer: PrayerName;
  previousPrayer: PrayerName;
  nextPrayerTimeIso: string;
  previousPrayerTimeIso: string;
  remainingMs: number;
  progress: number; // 0..1
  isAmber: boolean;
  isPulse: boolean;
  isSuppressedByAdhan: boolean;
  iqamaActive?: {
    prayer: ObligatoryPrayerName;
    remainingMs: number;
    totalMs: number;
  } | null;
  ramadan?: {
    isRamadan: boolean;
    nextEvent: 'imsak' | 'iftar';
    remainingMs: number;
  } | null;
}

export type AdhanNotchState =
  | { kind: 'hidden' }
  | {
      kind: 'pre_adhan';
      prayer: ObligatoryPrayerName;
      minutesRemaining: number;
      cityLabel: string;
      timeFormatted: string;
    }
  | {
      kind: 'adhan';
      prayer: ObligatoryPrayerName;
      isFriday: boolean;
      cityLabel: string;
      timeFormatted: string;
      voice: AdhanVoice;
      mode: AdhanPlayMode;
      volume: number;
      fadeInSeconds: number;
      muted: boolean;
      iqamaMinutes: number;
    }
  | {
      kind: 'dua';
      prayer: ObligatoryPrayerName;
      dua: AdhkarItem;
      durationSeconds: number;
      iqamaMinutes: number;
      iqamaRemainingMs: number | null;
    }
  | {
      kind: 'adhkar';
      item: AdhkarItem;
      durationSeconds: number;
      playSoftSound: boolean;
    };

export interface MonitorInfo {
  id: number;
  label: string;
  isPrimary: boolean;
  bounds: { x: number; y: number; width: number; height: number };
  workArea: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
}

export interface GeoLocationResult {
  ok: boolean;
  city?: City;
  detectedLat?: number;
  detectedLng?: number;
  detectedLabel?: string;
  error?: string;
}

export interface AppBootstrapPayload {
  settings: AppSettings;
  today: ComputedPrayerTimes;
  tomorrow: ComputedPrayerTimes;
  countdown: CountdownState;
  monitors: MonitorInfo[];
  voices: AdhanVoice[];
  activeCity: City;
  notchState: AdhanNotchState;
  appVersion: string;
  developerAr: string;
  developerLat: string;
  githubUrl: string;
  shouldShowWhatsNew: boolean;
}

// ── Auto-updater ─────────────────────────────────────────────────────────────

export interface UpdaterStateIdle { phase: 'idle' }
export interface UpdaterStateChecking { phase: 'checking' }
export interface UpdaterStateAvailable { phase: 'available'; version: string; releaseNotes: string }
export interface UpdaterStateDownloading { phase: 'downloading'; percent: number; version: string; releaseNotes: string }
export interface UpdaterStateReady { phase: 'ready'; version: string; releaseNotes: string }
export interface UpdaterStateError { phase: 'error'; message: string }
export interface UpdaterStateUpToDate { phase: 'up_to_date' }

export type UpdaterState =
  | UpdaterStateIdle
  | UpdaterStateChecking
  | UpdaterStateAvailable
  | UpdaterStateDownloading
  | UpdaterStateReady
  | UpdaterStateError
  | UpdaterStateUpToDate;

export type ThemeMode = 'dark' | 'light' | 'system';
export type TimeFormat = '24h' | '12h';
export type DigitStyle = 'western' | 'arabic';

export type PrayerName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ObligatoryPrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type PrayerNotificationMode = 'full' | 'short' | 'notification' | 'silent';
export type AdhanPlayMode = 'full' | 'takbeer' | 'beep';

export type CalculationMethodId =
  | 'algeria'
  | 'mwl'
  | 'isna'
  | 'umm_al_qura'
  | 'egyptian'
  | 'karachi'
  | 'moonsighting'
  | 'dubai'
  | 'qatar'
  | 'kuwait'
  | 'singapore'
  | 'turkey'
  | 'tehran'
  | 'custom';

export type HighLatitudeRuleId =
  | 'none'
  | 'middle_of_the_night'
  | 'seventh_of_the_night'
  | 'twilight_angle';

export type AsrSchool = 'standard' | 'hanafi';

export interface City {
  id: string;
  nameAr: string;
  nameLat: string;
  wilayaCode: string; // "01".."58" for Algerian wilayas, or country ISO code for global cities
  wilayaAr: string;
  wilayaLat: string;
  country?: string;
  countryCode?: string;
  region?: string;
  lat: number;
  lng: number;
  timezone: string;
  population?: number;
  isCapital?: boolean;
  isGlobal?: boolean;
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

export type PrayerModeMap = Record<ObligatoryPrayerName, PrayerNotificationMode>;

export interface IqamaOffsets {
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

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
  nameFr?: string;
  nameEn: string;
  muezzin: string;
  origin?: string;
  file: string;
  isCustom?: boolean;
  isFajrRecommended?: boolean;
  mode: AdhanPlayMode;
  license: string;
  sourceUrl?: string;
  remoteUrl?: string;
  archiveItem?: string;
  archiveQuery?: string;
  fallbackFile?: string;
  isCached?: boolean;
}

export type FloatingMode = 'attached' | 'floating';
export type FloatingSize = 'S' | 'M' | 'L';

export interface MonitorPosition {
  x: number;
  y: number;
}

export interface QuranPlaybackPreferences {
  reciterId: string;
  surahNumber: number;
  positionSeconds: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  repeatSurah: boolean;
  autoPlayNext: boolean;
}

export type DaytimePeriod = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface AppSettings {
  general: {
    theme: ThemeMode;
    timeFormat: TimeFormat;
    digitStyle: DigitStyle;
    autoStart: boolean;
    startMinimized: boolean;
    minimizeToTray: boolean;
    autoUpdateEnabled: boolean;
    quietMode: boolean;
    reactiveBackground: boolean;
    reactiveBackgroundPreview: DaytimePeriod | 'auto';
  };
  location: {
    mode: 'manual' | 'auto';
    cityId: string;
    customLat: number | null;
    customLng: number | null;
    customNameLat: string;
    customTimezone: string;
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
    hijriAdjustment: number;
  };
  adhan: {
    enabledPrayers: PrayerEnabledMap;
    prayerModes: PrayerModeMap;
    voiceId: string;
    fajrVoiceId: string;
    shortVoiceId: string;
    mode: AdhanPlayMode;
    volume: number;
    fadeInSeconds: number;
    fadeOutEnabled: boolean;
    fadeOutSeconds: number;
    preAdhanMinutes: number;
    iqamaEnabled: boolean;
    iqamaMinutes: IqamaOffsets;
    duaDurationSeconds: number;
    systemToastOnPrayer: boolean;
  };
  adhkar: {
    enabled: boolean;
    intervalMinutes: 15 | 30 | 60 | 120;
    order: 'random' | 'sequential';
    displaySeconds: number;
    playSoftSound: boolean;
    quietHoursEnabled: boolean;
    quietStart: string;
    quietEnd: string;
    aroundAdhanQuietMinutes: number;
    sleepTime: string;
    wakeupTime: string;
    enabledCategories: Record<AdhkarCategory, boolean>;
  };
  notches: {
    monitorId: number | null;
    hideOverFullscreen: boolean;
    adhanNotchEnabled: boolean;
    floating: {
      enabled: boolean;
      mode: FloatingMode;
      showSeconds: boolean;
      size: FloatingSize;
      opacity: number;
      theme: 'auto' | 'dark' | 'light';
      clickThroughLock: boolean;
      amberThresholdMinutes: number;
      pulseThresholdMinutes: number;
      positionsByMonitor: Record<string, MonitorPosition>;
      hiddenUntilTimestamp: number | null;
    };
  };
  quran: QuranPlaybackPreferences;
}

export interface ComputedPrayerTimes {
  dateKey: string; // YYYY-MM-DD in active timezone
  timezone: string;
  gregorianFormatted: string;
  hijri: {
    day: number;
    month: number;
    year: number;
    monthNameEn: string;
    monthNameAr: string;
    isRamadan: boolean;
    isFriday: boolean;
  };
  times: {
    imsak: string;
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
      snoozed?: boolean;
    }
  | {
      kind: 'adhan';
      prayer: ObligatoryPrayerName;
      isFriday: boolean;
      cityLabel: string;
      timeFormatted: string;
      voice: AdhanVoice;
      notificationMode: PrayerNotificationMode;
      mode: AdhanPlayMode;
      volume: number;
      fadeInSeconds: number;
      fadeOutEnabled: boolean;
      fadeOutSeconds: number;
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
  detectedCountry?: string;
  detectedTimezone?: string;
  error?: string;
}

export type RevelationType = 'Meccan' | 'Medinan';

export interface SurahMeta {
  number: number;
  nameEn: string;
  meaningEn: string;
  nameAr: string;
  revelationType: RevelationType;
  ayahCount: number;
}

export interface QuranReciter {
  id: string;
  nameEn: string;
  nameAr: string;
  style: string;
  origin: string;
  serverBaseUrl: string;
  bitrateLabel: string;
}

export interface AppBootstrapPayload {
  settings: AppSettings;
  today: ComputedPrayerTimes;
  tomorrow: ComputedPrayerTimes;
  countdown: CountdownState;
  monitors: MonitorInfo[];
  voices: AdhanVoice[];
  activeCity: City;
  activeTimezone: string;
  notchState: AdhanNotchState;
  appVersion: string;
  developerName: string;
  githubUrl: string;
  shouldShowWhatsNew: boolean;
  scheduleCacheCount: number;
}

export type QuranDownloadStatus = 'idle' | 'downloading' | 'downloaded' | 'error';

export interface QuranDownloadEntry {
  key: string; // `${reciterId}:${surahNumber}`
  reciterId: string;
  surahNumber: number;
  filePath: string;
  fileName: string;
  sizeBytes: number;
  downloadedAt: string;
}

export interface QuranDownloadProgress {
  key: string;
  reciterId: string;
  surahNumber: number;
  status: QuranDownloadStatus;
  progress: number; // 0..100
  sizeBytes?: number;
  error?: string;
}

export interface QuranDownloadsSnapshot {
  entries: QuranDownloadEntry[];
  totalBytes: number;
}

export type TajweedRuleId =
  | 'normal'
  | 'madd'
  | 'ghunnah'
  | 'qalqalah'
  | 'ikhfa'
  | 'warsh_special'
  | 'silent';

export interface TajweedRuleInfo {
  id: TajweedRuleId;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  colorDark: string;
  colorLight: string;
}

export interface MushafAyah {
  numberInSurah: number;
  text: string;
  juz?: number;
  page?: number;
}

export interface MushafSurahData {
  surahNumber: number;
  nameAr: string;
  nameEn: string;
  narration: 'warsh';
  source: 'local-cache' | 'online-api' | 'builtin-fallback';
  ayahs: MushafAyah[];
}

export interface MushafSourceInfo {
  hasBundledPdf: boolean;
  hasImportedPdf: boolean;
  activePdfFileName: string | null;
  activePdfSizeBytes: number;
  activePdfMediaUrl: string | null;
}

export interface MushafPdfExportRequest {
  scope: 'full-mushaf' | 'surah' | 'page-range';
  surahNumber?: number;
  startPage?: number;
  endPage?: number;
}

export interface MushafPdfExportResult {
  ok: boolean;
  canceled?: boolean;
  savedPath?: string;
  sizeBytes?: number;
  modeUsed?: 'copied-local-pdf' | 'generated-warsh-pdf';
  error?: string;
}

export type BookCategoryId = 'all' | 'hadith' | 'tafsir' | 'islamic_library';

export interface IslamicBookMeta {
  id: string;
  category: Exclude<BookCategoryId, 'all'>;
  titleAr: string;
  titleEn: string;
  authorAr: string;
  authorEn: string;
  descriptionAr: string;
  descriptionEn: string;
  apiSource: 'hadith-api' | 'quran-tafseer' | 'islamhouse';
  sourceParam: string;
  totalSections: number;
}

export interface IslamicBookSectionItem {
  id: string;
  numberLabel: string;
  titleAr?: string;
  textAr: string;
  reference?: string;
  externalUrl?: string;
}

export interface IslamicBookContentResponse {
  bookId: string;
  sectionId: number;
  sectionTitleAr: string;
  sectionTitleEn: string;
  items: IslamicBookSectionItem[];
  source: 'online-api' | 'local-cache' | 'offline-fallback';
  warning?: string;
}

export interface IslamicBookBookmark {
  bookId: string;
  sectionId: number;
  scrollIndex: number;
  updatedAt: string;
  labelAr: string;
}

export interface BooksUserState {
  bookmarks: Record<string, IslamicBookBookmark>;
  lastReadBookId: string | null;
  fontSize: number;
}

export interface IslamicOccasion {
  id: string;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthNameAr: string;
  hijriMonthNameEn: string;
  hijriYear: number;
  gregorianDateKey: string;
  gregorianFormatted: string;
  remainingDays: number;
  remainingHours: number;
  isToday: boolean;
}

export interface IstighfarPhrase {
  id: string;
  textAr: string;
  transliteration: string;
  meaningEn: string;
  defaultTarget: number;
  isCustom?: boolean;
}

export interface IstighfarStats {
  activePhraseId: string;
  targetCount: number;
  currentCount: number;
  todayDateKey: string;
  todayTotal: number;
  allTimeTotal: number;
  byPhrase: Record<string, number>;
  customPhrases: IstighfarPhrase[];
  soundOnTarget: boolean;
}

export type UpdaterStateIdle = { phase: 'idle' };
export interface UpdaterStateChecking {
  phase: 'checking';
}
export interface UpdaterStateAvailable {
  phase: 'available';
  version: string;
  releaseNotes: string;
}
export interface UpdaterStateDownloading {
  phase: 'downloading';
  percent: number;
  version: string;
  releaseNotes: string;
}
export interface UpdaterStateReady {
  phase: 'ready';
  version: string;
  releaseNotes: string;
}
export interface UpdaterStateError {
  phase: 'error';
  message: string;
}
export interface UpdaterStateUpToDate {
  phase: 'up_to_date';
}

export type UpdaterState =
  | UpdaterStateIdle
  | UpdaterStateChecking
  | UpdaterStateAvailable
  | UpdaterStateDownloading
  | UpdaterStateReady
  | UpdaterStateError
  | UpdaterStateUpToDate;

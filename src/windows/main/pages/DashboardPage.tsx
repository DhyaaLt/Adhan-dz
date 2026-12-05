import React, { useMemo } from 'react';
import {
  Bell,
  BellOff,
  CalendarHeart,
  Clock,
  Headphones,
  MapPin,
  Moon,
  Play,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Timer,
  Volume2,
  Volume1,
} from 'lucide-react';
import { CALCULATION_PRESETS } from '../../../shared/defaults';
import { resolveDaytimePeriod } from '../../../shared/daylight';
import {
  NOTIFICATION_MODE_LABELS,
  PRAYER_LABELS,
  UI_STRINGS,
  formatDigits,
} from '../../../shared/i18n';
import { computeUpcomingOccasions } from '../../../shared/occasions';
import {
  formatClockInZone,
  formatDuration,
  formatTimeInZone,
} from '../../../shared/prayer';
import type {
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  ObligatoryPrayerName,
  PrayerName,
  PrayerNotificationMode,
} from '../../../shared/types';

interface Props {
  settings: AppSettings;
  activeCity: City;
  activeTimezone: string;
  today: ComputedPrayerTimes;
  countdown: CountdownState;
  isDark: boolean;
  onOpenCityPicker: () => void;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenQuran: () => void;
  onOpenOccasions: () => void;
  onOpenIstighfar: () => void;
}

const PRAYER_ICONS: Record<PrayerName, React.ReactNode> = {
  fajr: <Sunrise className="w-4 h-4 opacity-70" />,
  sunrise: <Sun className="w-4 h-4 opacity-60" />,
  dhuhr: <Sun className="w-4 h-4 opacity-85" />,
  asr: <Sun className="w-4 h-4 opacity-70" />,
  maghrib: <Sunset className="w-4 h-4 opacity-80" />,
  isha: <Moon className="w-4 h-4 opacity-75" />,
};

const PRAYER_ORDER: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const MODE_CYCLE: PrayerNotificationMode[] = ['full', 'short', 'notification', 'silent'];

function modeIcon(mode: PrayerNotificationMode) {
  switch (mode) {
    case 'full':
      return <Volume2 className="w-3 h-3" />;
    case 'short':
      return <Volume1 className="w-3 h-3" />;
    case 'notification':
      return <Bell className="w-3 h-3" />;
    case 'silent':
      return <BellOff className="w-3 h-3" />;
  }
}

export const DashboardPage: React.FC<Props> = ({
  settings,
  activeCity,
  activeTimezone,
  today,
  countdown,
  isDark,
  onOpenCityPicker,
  onSaveSettings,
  onOpenQuran,
  onOpenOccasions,
  onOpenIstighfar,
}) => {
  const digits = settings.general.digitStyle;
  const timeFmt = settings.general.timeFormat;

  const atmosphere = useMemo(
    () =>
      resolveDaytimePeriod(
        new Date(countdown.nowIso),
        today,
        settings.general.reactiveBackgroundPreview ?? 'auto',
      ),
    [countdown.nowIso, settings.general.reactiveBackgroundPreview, today],
  );

  const nextOccasion = useMemo(
    () =>
      computeUpcomingOccasions(
        new Date(countdown.nowIso),
        activeTimezone,
        settings.calculation.hijriAdjustment,
      )[0],
    [activeTimezone, countdown.nowIso, settings.calculation.hijriAdjustment, today.dateKey],
  );

  const cityLabel = settings.location.useCustomCoords
    ? settings.location.customNameLat
    : activeCity.nameLat;

  const locationSub = settings.location.useCustomCoords
    ? `${settings.location.customLat?.toFixed(2)}, ${settings.location.customLng?.toFixed(2)}`
    : activeCity.isGlobal
      ? activeCity.country ?? activeCity.wilayaLat
      : `Wilaya ${activeCity.wilayaCode} · Algeria`;

  const localNowFormatted = formatClockInZone(
    new Date(countdown.nowIso),
    activeTimezone,
    digits,
    timeFmt,
    true,
  );

  const cyclePrayerMode = async (prayer: ObligatoryPrayerName) => {
    const current = settings.adhan.prayerModes[prayer] ?? 'full';
    const next = MODE_CYCLE[(MODE_CYCLE.indexOf(current) + 1) % MODE_CYCLE.length];
    await onSaveSettings({
      adhan: {
        ...settings.adhan,
        prayerModes: {
          ...settings.adhan.prayerModes,
          [prayer]: next,
        },
        enabledPrayers: {
          ...settings.adhan.enabledPrayers,
          [prayer]: next !== 'silent',
        },
      },
    });
  };

  const heroSurface = isDark
    ? 'bg-[#000000] border-white/15 text-white'
    : 'bg-[#09090b] border-black text-white';

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  return (
    <div className="space-y-6">
      {/* Hero Monochrome Instrument */}
      <section className={`relative overflow-hidden rounded-3xl border p-6 md:p-8 shadow-2xl ${heroSurface}`}>
        {/* Subtle hairline geometric accent */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />

        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
          <div className="space-y-4">
            {/* Top metadata strip */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
              <button
                onClick={onOpenCityPicker}
                className="px-3 py-1.5 rounded-full border border-white/20 bg-white/5 hover:bg-white/12 transition flex items-center gap-1.5 text-white font-medium"
              >
                <MapPin className="w-3.5 h-3.5 opacity-75" />
                <span>{cityLabel}</span>
                <span className="text-zinc-400">· {locationSub}</span>
              </button>

              <span className="px-3 py-1.5 rounded-full border border-white/12 bg-white/[0.03] font-mono text-zinc-200">
                {formatDigits(today.hijri.day, digits)} {today.hijri.monthNameEn}{' '}
                {formatDigits(today.hijri.year, digits)} AH
              </span>

              <span className="text-zinc-400 px-1">{today.gregorianFormatted}</span>
            </div>

            {/* Next Prayer Display */}
            <div className="pt-1">
              <div className="flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-zinc-400 font-semibold">
                <span>{UI_STRINGS.nextPrayer}</span>
                <span className="w-6 h-px bg-white/20" />
                <span className="font-mono tracking-normal normal-case text-zinc-300">
                  {activeTimezone}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-4 mt-2">
                <h1 className="font-editorial text-4xl md:text-5xl font-bold tracking-tight text-white">
                  {PRAYER_LABELS[countdown.nextPrayer]}
                </h1>
                <span className="text-2xl font-mono text-zinc-300 tabular-nums">
                  {formatTimeInZone(countdown.nextPrayerTimeIso, activeTimezone, digits, timeFmt)}
                </span>
              </div>
            </div>

            {/* Ramadan / Iqama / Method Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400">
                {CALCULATION_PRESETS[settings.calculation.method].labelEn} ·{' '}
                {settings.calculation.asrSchool === 'hanafi' ? 'Hanafi Asr' : 'Standard Asr'}
              </span>

              {countdown.ramadan?.isRamadan && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-white/25 bg-white/10 text-white text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {countdown.ramadan.nextEvent === 'iftar'
                      ? UI_STRINGS.ramadanIftarIn
                      : UI_STRINGS.ramadanImsakIn}{' '}
                    <span className="font-mono tabular-nums">
                      {formatDuration(countdown.ramadan.remainingMs, true, digits)}
                    </span>
                  </span>
                </span>
              )}

              {countdown.iqamaActive && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-white/30 bg-white text-black text-xs font-bold">
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {UI_STRINGS.iqamaIn}:{' '}
                    <span className="font-mono tabular-nums">
                      {formatDuration(countdown.iqamaActive.remainingMs, true, digits)}
                    </span>
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Right Focal Countdown & Local Clock */}
          <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>{UI_STRINGS.localTime}:</span>
              <span className="font-mono text-zinc-200 tabular-nums font-semibold">
                {localNowFormatted}
              </span>
            </div>

            <div className="text-[11px] uppercase tracking-[0.18em] text-zinc-400 font-semibold">
              {UI_STRINGS.remaining}
            </div>

            <div
              className={`font-mono text-5xl md:text-6xl font-bold tabular-nums tracking-tight ${
                countdown.isPulse ? 'text-white animate-pulse' : 'text-white'
              }`}
            >
              {formatDuration(countdown.remainingMs, true, digits)}
            </div>

            <div className="w-full sm:w-64 h-1.5 rounded-full bg-white/12 overflow-hidden mt-1">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${Math.round(countdown.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 6 Daily Prayer Schedule Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {PRAYER_ORDER.map((prayer) => {
          const isNext = countdown.nextPrayer === prayer;
          const isCurrent = countdown.previousPrayer === prayer;
          const timeStr = formatTimeInZone(today.times[prayer], activeTimezone, digits, timeFmt);
          const offset = settings.calculation.offsets[prayer];
          const isObligatory = prayer !== 'sunrise';
          const pMode = isObligatory ? settings.adhan.prayerModes[prayer] ?? 'full' : null;

          return (
            <div
              key={prayer}
              className={`rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                isNext
                  ? isDark
                    ? 'bg-white text-black border-white shadow-xl'
                    : 'bg-black text-white border-black shadow-xl'
                  : isCurrent
                    ? isDark
                      ? 'bg-[#121215] border-white/30 text-white'
                      : 'bg-zinc-100 border-black/30 text-black'
                    : cardSurface
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-85">
                    {PRAYER_LABELS[prayer]}
                  </span>
                  {PRAYER_ICONS[prayer]}
                </div>

                <div className="mt-3 font-mono text-2xl font-bold tabular-nums tracking-tight">
                  {timeStr}
                </div>

                <div className="mt-1 flex items-center gap-2 min-h-[18px]">
                  {isNext && (
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      Next
                    </span>
                  )}
                  {!isNext && isCurrent && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                      Current
                    </span>
                  )}
                  {offset !== 0 && (
                    <span className="text-[10px] font-mono opacity-60">
                      {offset > 0 ? `+${offset}m` : `${offset}m`}
                    </span>
                  )}
                </div>
              </div>

              {isObligatory && pMode && (
                <button
                  type="button"
                  onClick={() => void cyclePrayerMode(prayer)}
                  title="Click to cycle prayer alert mode"
                  className={`mt-3 w-full px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-1 transition ${
                    isNext
                      ? isDark
                        ? 'border-black/20 hover:bg-black/8 text-black/85'
                        : 'border-white/25 hover:bg-white/10 text-white/90'
                      : isDark
                        ? 'border-white/10 hover:bg-white/8 text-zinc-400 hover:text-white'
                        : 'border-black/10 hover:bg-black/5 text-zinc-600 hover:text-black'
                  }`}
                >
                  <span className="truncate">{NOTIFICATION_MODE_LABELS[pMode]}</span>
                  {modeIcon(pMode)}
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Optional Astronomical / Sunnah Times */}
      {settings.calculation.showOptionalTimes && (
        <section className={`grid grid-cols-1 sm:grid-cols-3 gap-3.5 rounded-2xl border p-4 ${cardSurface}`}>
          <div className="flex items-center justify-between px-2">
            <span className="text-xs uppercase tracking-wider opacity-60 font-semibold">
              {UI_STRINGS.imsak}
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatTimeInZone(today.times.imsak, activeTimezone, digits, timeFmt)}
            </span>
          </div>
          <div className="flex items-center justify-between px-2 sm:border-l border-current/10">
            <span className="text-xs uppercase tracking-wider opacity-60 font-semibold">
              {UI_STRINGS.midnight}
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatTimeInZone(today.times.midnight, activeTimezone, digits, timeFmt)}
            </span>
          </div>
          <div className="flex items-center justify-between px-2 sm:border-l border-current/10">
            <span className="text-xs uppercase tracking-wider opacity-60 font-semibold">
              {UI_STRINGS.lastThird}
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatTimeInZone(today.times.lastThird, activeTimezone, digits, timeFmt)}
            </span>
          </div>
        </section>
      )}

      {/* Upcoming Islamic Occasion + Daytime Period Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {nextOccasion && (
          <button
            type="button"
            onClick={onOpenOccasions}
            className={`text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition hover:border-current/30 ${cardSurface}`}
          >
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] uppercase tracking-wider opacity-55 font-semibold flex items-center gap-1.5">
                <CalendarHeart className="w-3.5 h-3.5" />
                <span>Next Islamic Occasion</span>
              </div>
              <div className="font-bold text-sm truncate">
                {nextOccasion.nameEn} · <span className="font-arabic">{nextOccasion.nameAr}</span>
              </div>
              <div className="text-[11px] font-mono opacity-60">
                {nextOccasion.hijriDay} {nextOccasion.hijriMonthNameEn} · {nextOccasion.gregorianFormatted}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl border border-current/20 font-mono text-sm font-bold shrink-0">
              {nextOccasion.isToday ? 'Today' : `${nextOccasion.remainingDays}d`}
            </div>
          </button>
        )}

        <div className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${cardSurface}`}>
          <div className="space-y-1">
            <div className="text-[11px] uppercase tracking-wider opacity-55 font-semibold">
              Reactive Atmosphere · {atmosphere.labelEn}
            </div>
            <div className="font-arabic text-sm font-bold">{atmosphere.labelAr}</div>
            <div className="text-[11px] opacity-60">
              {settings.general.reactiveBackground ? 'Synced with live prayer windows' : 'Static monochrome backdrop'}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenIstighfar}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${secondaryBtn}`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Istighfar Counter</span>
          </button>
        </div>
      </section>

      {/* Quick Instrument Controls & Quran Shortcut */}
      <section className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardSurface}`}>
        <div className="text-xs opacity-60">{UI_STRINGS.offlineNote}</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void window.adhanApi.previewAdhanNotch()}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${primaryBtn}`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{UI_STRINGS.previewNotch}</span>
          </button>
          <button
            onClick={() => void window.adhanApi.simulateAdhanIn(10)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{UI_STRINGS.simulateAdhan10s}</span>
          </button>
          <button
            onClick={() => void window.adhanApi.previewAdhkar()}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{UI_STRINGS.previewAdhkar}</span>
          </button>
          <button
            onClick={onOpenQuran}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>{UI_STRINGS.navQuran}</span>
          </button>
        </div>
      </section>
    </div>
  );
};

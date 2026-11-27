import React from 'react';
import { Bell, Clock, Moon, Sparkles, Sun, Sunrise, Sunset, Play, Timer } from 'lucide-react';
import { PRAYER_LABELS, UI_STRINGS, formatDigits } from '../../../shared/i18n';
import { formatDuration, formatTimeAlgiers } from '../../../shared/prayer';
import type {
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  Language,
  PrayerName,
} from '../../../shared/types';

interface Props {
  settings: AppSettings;
  activeCity: City;
  today: ComputedPrayerTimes;
  countdown: CountdownState;
  lang: Language;
  isDark: boolean;
  onOpenCityPicker: () => void;
}

const PRAYER_ICONS: Record<PrayerName, React.ReactNode> = {
  fajr: <Sunrise className="w-4 h-4 text-sky-400" />,
  sunrise: <Sun className="w-4 h-4 text-amber-300" />,
  dhuhr: <Sun className="w-4 h-4 text-yellow-400" />,
  asr: <Sun className="w-4 h-4 text-orange-400" />,
  maghrib: <Sunset className="w-4 h-4 text-rose-400" />,
  isha: <Moon className="w-4 h-4 text-indigo-300" />,
};

const PRAYER_ORDER: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const DashboardPage: React.FC<Props> = ({
  settings,
  activeCity,
  today,
  countdown,
  lang,
  isDark,
  onOpenCityPicker,
}) => {
  const t = UI_STRINGS[lang];
  const digits = settings.general.digitStyle;
  const cityLabel = settings.location.useCustomCoords
    ? lang === 'ar'
      ? settings.location.customNameAr
      : settings.location.customNameLat
    : lang === 'ar'
      ? activeCity.nameAr
      : activeCity.nameLat;

  const hijriMonth =
    lang === 'ar'
      ? today.hijri.monthNameAr
      : lang === 'fr'
        ? today.hijri.monthNameFr
        : today.hijri.monthNameEn;

  return (
    <div className="space-y-6">
      {/* Hero Next Prayer Card */}
      <div
        className={`relative overflow-hidden rounded-3xl border p-6 md:p-8 ${
          isDark
            ? 'bg-gradient-to-br from-[#0c241b] via-[#0a1b15] to-[#07110d] border-emerald-500/30'
            : 'bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 text-white border-emerald-600'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-200/90">
              <button
                onClick={onOpenCityPicker}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 transition flex items-center gap-1.5"
              >
                <span>{cityLabel}</span>
                {!settings.location.useCustomCoords && (
                  <span className="opacity-75">({activeCity.wilayaCode})</span>
                )}
              </button>
              <span className="px-3 py-1 rounded-full bg-black/25">
                {formatDigits(today.hijri.day, digits)} {hijriMonth}{' '}
                {formatDigits(today.hijri.year, digits)}
              </span>
              <span className="opacity-80">{today.gregorianFormatted[lang]}</span>
            </div>

            <div className="pt-2">
              <div className="text-sm text-emerald-200/80 font-medium">{t.nextPrayer}</div>
              <div className="flex items-baseline gap-4 mt-1">
                <h1 className="text-3xl md:text-4xl font-bold text-white">
                  {PRAYER_LABELS[countdown.nextPrayer][lang]}
                </h1>
                <span className="text-xl font-mono text-emerald-300">
                  {formatTimeAlgiers(countdown.nextPrayerTimeIso, digits)}
                </span>
              </div>
            </div>

            {countdown.ramadan?.isRamadan && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {countdown.ramadan.nextEvent === 'iftar' ? t.ramadanIftarIn : t.ramadanImsakIn}:{' '}
                  <span className="font-mono">
                    {formatDuration(countdown.ramadan.remainingMs, true, digits)}
                  </span>
                </span>
              </div>
            )}

            {countdown.iqamaActive && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-400/15 border border-emerald-300/30 text-emerald-100 text-xs font-semibold ms-2">
                <Timer className="w-3.5 h-3.5" />
                <span>
                  {t.iqamaIn}:{' '}
                  <span className="font-mono">
                    {formatDuration(countdown.iqamaActive.remainingMs, true, digits)}
                  </span>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start md:items-end gap-2">
            <span className="text-xs uppercase tracking-wider text-emerald-200/75">{t.remaining}</span>
            <div
              className={`font-mono text-4xl md:text-5xl font-bold tabular-nums tracking-tight ${
                countdown.isAmber ? 'text-amber-300' : 'text-white'
              }`}
            >
              {formatDuration(countdown.remainingMs, true, digits)}
            </div>
            <div className="w-56 h-2 rounded-full bg-black/35 overflow-hidden mt-1">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  countdown.isAmber ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.round(countdown.progress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6 Daily Prayer Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {PRAYER_ORDER.map((prayer) => {
          const isNext = countdown.nextPrayer === prayer;
          const timeStr = formatTimeAlgiers(today.times[prayer], digits);
          const offset = settings.calculation.offsets[prayer];
          return (
            <div
              key={prayer}
              className={`rounded-2xl border p-4 transition-all ${
                isNext
                  ? isDark
                    ? 'bg-emerald-500/15 border-emerald-400/50 shadow-lg shadow-emerald-950/40'
                    : 'bg-emerald-50 border-emerald-600 shadow-md'
                  : isDark
                    ? 'bg-[#0c1b15] border-white/10'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{PRAYER_LABELS[prayer][lang]}</span>
                {PRAYER_ICONS[prayer]}
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tabular-nums">{timeStr}</div>
              {offset !== 0 && (
                <div className="mt-1 text-[11px] opacity-60">
                  {offset > 0 ? `+${offset}` : offset} {t.minutesUnit}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Optional Times: Imsak, Midnight, Last Third */}
      {settings.calculation.showOptionalTimes && (
        <div
          className={`grid grid-cols-1 sm:grid-cols-3 gap-3.5 rounded-2xl border p-4 ${
            isDark ? 'bg-[#0b1712] border-white/10' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between px-2">
            <span className="text-sm opacity-75">{t.imsak}</span>
            <span className="font-mono font-bold">{formatTimeAlgiers(today.times.imsak, digits)}</span>
          </div>
          <div className="flex items-center justify-between px-2 sm:border-s border-current/10">
            <span className="text-sm opacity-75">{t.midnight}</span>
            <span className="font-mono font-bold">{formatTimeAlgiers(today.times.midnight, digits)}</span>
          </div>
          <div className="flex items-center justify-between px-2 sm:border-s border-current/10">
            <span className="text-sm opacity-75">{t.lastThird}</span>
            <span className="font-mono font-bold">{formatTimeAlgiers(today.times.lastThird, digits)}</span>
          </div>
        </div>
      )}

      {/* Quick Interactive Test & Simulation Strip */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          isDark ? 'bg-[#0b1712] border-white/10' : 'bg-white border-slate-200'
        }`}
      >
        <div className="text-xs opacity-70">{t.offlineNote}</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.adhanApi.previewAdhanNotch()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{t.previewNotch}</span>
          </button>
          <button
            onClick={() => window.adhanApi.simulateAdhanIn(10)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              isDark ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Play className="w-3.5 h-3.5 text-emerald-500" />
            <span>{t.simulateAdhan10s}</span>
          </button>
          <button
            onClick={() => window.adhanApi.previewAdhkar()}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              isDark ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-emerald-500" />
            <span>{t.previewAdhkar}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import { CalendarHeart, Clock } from 'lucide-react';
import { computeUpcomingOccasions } from '../../../shared/occasions';
import type { AppSettings, ComputedPrayerTimes, CountdownState } from '../../../shared/types';

interface Props {
  settings: AppSettings;
  activeTimezone: string;
  today: ComputedPrayerTimes;
  countdown: CountdownState;
  isDark: boolean;
}

export const OccasionsPage: React.FC<Props> = ({
  settings,
  activeTimezone,
  today,
  countdown,
  isDark,
}) => {
  const occasions = useMemo(
    () =>
      computeUpcomingOccasions(
        new Date(countdown.nowIso),
        activeTimezone,
        settings.calculation.hijriAdjustment,
      ),
    [activeTimezone, countdown.nowIso, settings.calculation.hijriAdjustment, today.dateKey],
  );

  const nextOccasion = occasions[0];

  const heroSurface = isDark
    ? 'bg-black border-white/15 text-white'
    : 'bg-[#09090b] border-black text-white';

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  return (
    <div className="space-y-5">
      {/* Featured Next Occasion */}
      {nextOccasion && (
        <section className={`rounded-3xl border p-6 md:p-7 shadow-2xl ${heroSurface}`}>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-[0.2em] text-zinc-400 font-semibold flex items-center gap-2">
                <CalendarHeart className="w-4 h-4" />
                <span>Next Islamic Occasion · المناسبة الإسلامية القادمة</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-editorial text-3xl font-bold">{nextOccasion.nameEn}</h1>
                <span dir="rtl" className="font-sacred text-2xl text-zinc-200">
                  {nextOccasion.nameAr}
                </span>
              </div>
              <p className="text-xs text-zinc-300">{nextOccasion.subtitleEn}</p>
              <div className="text-xs text-zinc-400 font-mono">
                {nextOccasion.hijriDay} {nextOccasion.hijriMonthNameEn} {nextOccasion.hijriYear} AH ·{' '}
                {nextOccasion.gregorianFormatted}
              </div>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-4 text-center shrink-0">
              <div className="text-[11px] uppercase tracking-widest text-zinc-400">
                {nextOccasion.isToday ? 'Happening Today' : 'Time Remaining · كم يتبقى'}
              </div>
              <div className="font-mono text-4xl font-bold mt-1 tabular-nums">
                {nextOccasion.isToday ? 'TODAY' : `${nextOccasion.remainingDays}d`}
              </div>
              {!nextOccasion.isToday && (
                <div className="text-[11px] font-mono text-zinc-400 mt-1">
                  ≈ {nextOccasion.remainingHours} hours
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Full Occasions Calendar List */}
      <section className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-xl font-bold">Islamic Occasions Calendar</h2>
            <p className="text-xs opacity-65">
              Calculated with Umm al-Qura Hijri calendar ({settings.calculation.hijriAdjustment >= 0 ? `+${settings.calculation.hijriAdjustment}` : settings.calculation.hijriAdjustment}d offset) · Today:{' '}
              <span className="font-semibold">
                {today.hijri.day} {today.hijri.monthNameEn} {today.hijri.year}
              </span>
            </p>
          </div>
          <span dir="rtl" className="font-arabic text-base font-bold opacity-80">
            تقويم المناسبات الإسلامية والعد التنازلي
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {occasions.map((occ, idx) => (
            <div
              key={occ.id}
              className={`rounded-2xl border p-4 flex items-center justify-between gap-4 ${
                idx === 0
                  ? isDark
                    ? 'border-white/35 bg-white/[0.04]'
                    : 'border-black/35 bg-black/[0.03]'
                  : 'border-current/12'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm">{occ.nameEn}</span>
                  <span dir="rtl" className="font-arabic text-sm font-semibold opacity-80">
                    {occ.nameAr}
                  </span>
                </div>
                <div className="text-xs opacity-65 truncate">{occ.subtitleAr}</div>
                <div className="text-[11px] font-mono opacity-55">
                  {occ.hijriDay} {occ.hijriMonthNameAr} {occ.hijriYear} · {occ.gregorianFormatted}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-current/20 font-mono text-sm font-bold tabular-nums">
                  <Clock className="w-3.5 h-3.5 opacity-65" />
                  <span>{occ.isToday ? 'Today' : `${occ.remainingDays} days`}</span>
                </div>
                {!occ.isToday && (
                  <div className="text-[10px] opacity-55 mt-1 font-arabic" dir="rtl">
                    متبقي {occ.remainingDays} يوم
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { PRAYER_LABELS, UI_STRINGS, formatDigits } from '../../../shared/i18n';
import { formatTimeInZone, getDatePartsInTimezone } from '../../../shared/prayer';
import type { AppSettings, City, ComputedPrayerTimes } from '../../../shared/types';

interface Props {
  settings: AppSettings;
  activeCity: City;
  activeTimezone: string;
  isDark: boolean;
}

export const TimetablePage: React.FC<Props> = ({ settings, activeCity, activeTimezone, isDark }) => {
  const digits = settings.general.digitStyle;
  const timeFmt = settings.general.timeFormat;
  const nowParts = getDatePartsInTimezone(new Date(), activeTimezone);

  const [year, setYear] = useState(nowParts.year);
  const [month, setMonth] = useState(nowParts.month);
  const [rows, setRows] = useState<ComputedPrayerTimes[]>([]);

  useEffect(() => {
    let active = true;
    window.adhanApi.getMonthlyTimetable(year, month).then((data) => {
      if (active) setRows(data);
    });
    return () => {
      active = false;
    };
  }, [year, month, settings.location, settings.calculation, activeTimezone]);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth() + 1);
  };

  const cityName = settings.location.useCustomCoords ? settings.location.customNameLat : activeCity.nameLat;

  const handleExportCsv = () => {
    const headers = ['Date', 'Hijri', 'Imsak', 'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.dateKey,
          `${r.hijri.day} ${r.hijri.monthNameEn} ${r.hijri.year}`,
          formatTimeInZone(r.times.imsak, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.fajr, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.sunrise, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.dhuhr, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.asr, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.maghrib, activeTimezone, 'western', timeFmt),
          formatTimeInZone(r.times.isha, activeTimezone, 'western', timeFmt),
        ].join(','),
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adhan-dz-${cityName.toLowerCase().replace(/\s+/g, '-')}-${year}-${String(month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthTitle = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 15)));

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-xl border border-current/15 hover:bg-current/10 transition"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-editorial text-xl font-bold min-w-[175px] text-center">{monthTitle}</h2>
            <button
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-xl border border-current/15 hover:bg-current/10 transition"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <span className="text-xs opacity-55 hidden sm:inline">
            {cityName} · <span className="font-mono">{activeTimezone}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${primaryBtn}`}
          >
            <Download className="w-4 h-4" />
            <span>{UI_STRINGS.exportCsv}</span>
          </button>
          <button
            onClick={() => window.print()}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
          >
            <Printer className="w-4 h-4" />
            <span>{UI_STRINGS.printTable}</span>
          </button>
        </div>
      </div>

      <div className={`rounded-2xl border overflow-x-auto ${cardSurface}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-current/10 text-[11px] uppercase tracking-wider opacity-60">
              <th className="py-3.5 px-3 text-left">Date</th>
              <th className="py-3.5 px-3 text-left">Hijri</th>
              <th className="py-3.5 px-3 text-center">{UI_STRINGS.imsak}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.fajr}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.sunrise}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.dhuhr}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.asr}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.maghrib}</th>
              <th className="py-3.5 px-3 text-center">{PRAYER_LABELS.isha}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-current/8">
            {rows.map((r) => {
              const isToday = r.dateKey === nowParts.dateKey;
              return (
                <tr
                  key={r.dateKey}
                  className={
                    isToday
                      ? isDark
                        ? 'bg-white text-black font-bold'
                        : 'bg-black text-white font-bold'
                      : r.hijri.isFriday
                        ? isDark
                          ? 'bg-white/[0.04]'
                          : 'bg-black/[0.03]'
                        : ''
                  }
                >
                  <td className="py-2.5 px-3 font-mono text-xs tabular-nums">
                    {formatDigits(r.dateKey, digits)}
                  </td>
                  <td className="py-2.5 px-3 text-xs">
                    {formatDigits(r.hijri.day, digits)} {r.hijri.monthNameEn}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums opacity-70">
                    {formatTimeInZone(r.times.imsak, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                    {formatTimeInZone(r.times.fajr, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums opacity-70">
                    {formatTimeInZone(r.times.sunrise, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                    {formatTimeInZone(r.times.dhuhr, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                    {formatTimeInZone(r.times.asr, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                    {formatTimeInZone(r.times.maghrib, activeTimezone, digits, timeFmt)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                    {formatTimeInZone(r.times.isha, activeTimezone, digits, timeFmt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

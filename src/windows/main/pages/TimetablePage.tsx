import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { PRAYER_LABELS, UI_STRINGS, formatDigits } from '../../../shared/i18n';
import { formatTimeAlgiers, getAlgiersDateParts } from '../../../shared/prayer';
import type { AppSettings, City, ComputedPrayerTimes, Language } from '../../../shared/types';

interface Props {
  settings: AppSettings;
  activeCity: City;
  lang: Language;
  isDark: boolean;
}

export const TimetablePage: React.FC<Props> = ({ settings, activeCity, lang, isDark }) => {
  const t = UI_STRINGS[lang];
  const digits = settings.general.digitStyle;
  const nowParts = getAlgiersDateParts(new Date());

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
  }, [year, month, settings.location, settings.calculation]);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth() + 1);
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Hijri', 'Imsak', 'Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.dateKey,
          `${r.hijri.day}-${r.hijri.month}-${r.hijri.year}`,
          formatTimeAlgiers(r.times.imsak, 'western'),
          formatTimeAlgiers(r.times.fajr, 'western'),
          formatTimeAlgiers(r.times.sunrise, 'western'),
          formatTimeAlgiers(r.times.dhuhr, 'western'),
          formatTimeAlgiers(r.times.asr, 'western'),
          formatTimeAlgiers(r.times.maghrib, 'western'),
          formatTimeAlgiers(r.times.isha, 'western'),
        ].join(','),
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adhan-dz-${activeCity.nameLat.toLowerCase().replace(/\s+/g, '-')}-${year}-${String(month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monthTitle = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 15)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <button
            onClick={() => shiftMonth(-1)}
            className="p-2 rounded-xl border border-current/15 hover:bg-current/10 transition"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
          <h2 className="text-lg font-bold min-w-[160px] text-center">{monthTitle}</h2>
          <button
            onClick={() => shiftMonth(1)}
            className="p-2 rounded-xl border border-current/15 hover:bg-current/10 transition"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportCsv}</span>
          </button>
          <button
            onClick={() => window.print()}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              isDark ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>{t.printTable}</span>
          </button>
        </div>
      </div>

      <div
        className={`rounded-2xl border overflow-x-auto ${
          isDark ? 'bg-[#0b1712] border-white/10' : 'bg-white border-slate-200'
        }`}
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-current/10 text-xs opacity-75">
              <th className="py-3 px-3 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
              <th className="py-3 px-3 text-start">{lang === 'ar' ? 'الهجري' : 'Hijri'}</th>
              <th className="py-3 px-3 text-center">{t.imsak}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.fajr[lang]}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.sunrise[lang]}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.dhuhr[lang]}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.asr[lang]}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.maghrib[lang]}</th>
              <th className="py-3 px-3 text-center">{PRAYER_LABELS.isha[lang]}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-current/5">
            {rows.map((r) => {
              const isToday = r.dateKey === nowParts.dateKey;
              const hMonth =
                lang === 'ar'
                  ? r.hijri.monthNameAr
                  : lang === 'fr'
                    ? r.hijri.monthNameFr
                    : r.hijri.monthNameEn;
              return (
                <tr
                  key={r.dateKey}
                  className={
                    isToday
                      ? 'bg-emerald-500/15 font-semibold'
                      : r.hijri.isFriday
                        ? 'bg-emerald-500/5'
                        : ''
                  }
                >
                  <td className="py-2.5 px-3 font-mono text-xs">{formatDigits(r.dateKey, digits)}</td>
                  <td className="py-2.5 px-3 text-xs">
                    {formatDigits(r.hijri.day, digits)} {hMonth}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs opacity-75">
                    {formatTimeAlgiers(r.times.imsak, digits)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono">{formatTimeAlgiers(r.times.fajr, digits)}</td>
                  <td className="py-2.5 px-3 text-center font-mono text-xs opacity-75">
                    {formatTimeAlgiers(r.times.sunrise, digits)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono">{formatTimeAlgiers(r.times.dhuhr, digits)}</td>
                  <td className="py-2.5 px-3 text-center font-mono">{formatTimeAlgiers(r.times.asr, digits)}</td>
                  <td className="py-2.5 px-3 text-center font-mono">{formatTimeAlgiers(r.times.maghrib, digits)}</td>
                  <td className="py-2.5 px-3 text-center font-mono">{formatTimeAlgiers(r.times.isha, digits)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

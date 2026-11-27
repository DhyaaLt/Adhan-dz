import React, { useEffect, useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { ADHKAR_CATEGORY_LABELS, UI_STRINGS, formatDigits } from '../../../shared/i18n';
import type { AdhkarCategory, AdhkarItem, AppSettings, Language } from '../../../shared/types';

interface Props {
  settings: AppSettings;
  lang: Language;
  isDark: boolean;
}

const CATEGORIES: AdhkarCategory[] = [
  'morning',
  'evening',
  'post_prayer',
  'after_adhan',
  'tasbih_istighfar',
  'friday',
  'sleep',
  'wakeup',
  'quran_duas',
  'prophetic_duas',
  'ramadan',
];

export const AdhkarPage: React.FC<Props> = ({ settings, lang, isDark }) => {
  const t = UI_STRINGS[lang];
  const digits = settings.general.digitStyle;
  const [items, setItems] = useState<AdhkarItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<AdhkarCategory | 'all'>('all');

  useEffect(() => {
    window.adhanApi.getAllAdhkar().then(setItems);
  }, []);

  const filtered =
    selectedCategory === 'all' ? items : items.filter((item) => item.category === selectedCategory);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-emerald-500" />
          <h2 className="text-xl font-bold">{t.navAdhkar}</h2>
        </div>
        <button
          onClick={() => window.adhanApi.previewAdhkar()}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <Sparkles className="w-4 h-4" />
          <span>{t.previewAdhkar}</span>
        </button>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
            selectedCategory === 'all'
              ? 'bg-emerald-600 text-white'
              : isDark
                ? 'bg-white/5 hover:bg-white/10 text-zinc-300'
                : 'bg-slate-200/80 hover:bg-slate-200 text-slate-700'
          }`}
        >
          {lang === 'ar' ? 'الكل' : lang === 'fr' ? 'Tout' : 'All'} ({formatDigits(items.length, digits)})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              selectedCategory === cat
                ? 'bg-emerald-600 text-white'
                : isDark
                  ? 'bg-white/5 hover:bg-white/10 text-zinc-300'
                  : 'bg-slate-200/80 hover:bg-slate-200 text-slate-700'
            }`}
          >
            {ADHKAR_CATEGORY_LABELS[cat][lang]}
          </button>
        ))}
      </div>

      {/* Adhkar Cards */}
      <div className="grid grid-cols-1 gap-3.5">
        {filtered.map((item) => (
          <div
            key={item.id}
            className={`rounded-2xl border p-5 space-y-3 ${
              isDark ? 'bg-[#0b1712] border-white/10' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">
                {ADHKAR_CATEGORY_LABELS[item.category][lang]}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-current/5 opacity-80">
                {t.repetitions}: {formatDigits(item.repetitions, digits)}×
              </span>
            </div>

            <p className="font-sacred text-xl leading-loose">{item.textAr}</p>

            {lang !== 'ar' && (item.textFr || item.textEn) && (
              <p className="text-sm opacity-80 leading-relaxed">
                {lang === 'fr' ? item.textFr : item.textEn}
              </p>
            )}

            <div className="text-xs opacity-60 pt-1 border-t border-current/10">
              {t.source}: {item.source}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

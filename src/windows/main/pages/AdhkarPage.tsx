import React, { useEffect, useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { ADHKAR_CATEGORY_LABELS, UI_STRINGS, formatDigits } from '../../../shared/i18n';
import type { AdhkarCategory, AdhkarItem, AppSettings } from '../../../shared/types';

interface Props {
  settings: AppSettings;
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

export const AdhkarPage: React.FC<Props> = ({ settings, isDark }) => {
  const digits = settings.general.digitStyle;
  const [items, setItems] = useState<AdhkarItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<AdhkarCategory | 'all'>('all');

  useEffect(() => {
    window.adhanApi.getAllAdhkar().then(setItems);
  }, []);

  const filtered =
    selectedCategory === 'all' ? items : items.filter((item) => item.category === selectedCategory);

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 opacity-80" />
          <h2 className="font-editorial text-2xl font-bold">{UI_STRINGS.navAdhkar}</h2>
        </div>
        <button
          onClick={() => void window.adhanApi.previewAdhkar()}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${primaryBtn}`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{UI_STRINGS.previewAdhkar}</span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
            selectedCategory === 'all'
              ? isDark
                ? 'bg-white text-black border-white'
                : 'bg-black text-white border-black'
              : isDark
                ? 'border-white/12 text-zinc-400 hover:text-white hover:border-white/25'
                : 'border-black/12 text-zinc-600 hover:text-black hover:border-black/25'
          }`}
        >
          All ({formatDigits(items.length, digits)})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
              selectedCategory === cat
                ? isDark
                  ? 'bg-white text-black border-white'
                  : 'bg-black text-white border-black'
                : isDark
                  ? 'border-white/12 text-zinc-400 hover:text-white hover:border-white/25'
                  : 'border-black/12 text-zinc-600 hover:text-black hover:border-black/25'
            }`}
          >
            {ADHKAR_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Adhkar Cards */}
      <div className="grid grid-cols-1 gap-3.5">
        {filtered.map((item) => (
          <article key={item.id} className={`rounded-2xl border p-5 space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`px-2.5 py-1 rounded-full border font-semibold ${
                  isDark
                    ? 'border-white/20 bg-white/8 text-white'
                    : 'border-black/15 bg-black/5 text-black'
                }`}
              >
                {ADHKAR_CATEGORY_LABELS[item.category]}
              </span>
              <span className="px-2.5 py-1 rounded-full border border-current/15 font-mono opacity-75">
                {UI_STRINGS.repetitions}: {formatDigits(item.repetitions, digits)}×
              </span>
            </div>

            {item.textEn && (
              <p className="text-sm leading-relaxed opacity-90">{item.textEn}</p>
            )}

            <p className="font-sacred text-xl leading-loose opacity-95 pt-1" dir="rtl">
              {item.textAr}
            </p>

            <div className="text-[11px] opacity-55 pt-2 border-t border-current/10">
              {UI_STRINGS.source}: {item.source}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

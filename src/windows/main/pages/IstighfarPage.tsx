import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { createDefaultIstighfarStats, PRESET_ISTIGHFAR_PHRASES } from '../../../shared/istighfar';
import type { IstighfarPhrase, IstighfarStats } from '../../../shared/types';

interface Props {
  isDark: boolean;
}

const TARGET_OPTIONS = [33, 99, 100, 500, 1000, 0]; // 0 = unlimited

export const IstighfarPage: React.FC<Props> = ({ isDark }) => {
  const [stats, setStats] = useState<IstighfarStats>(() =>
    createDefaultIstighfarStats(new Date().toISOString().slice(0, 10)),
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customAr, setCustomAr] = useState('');
  const [customTranslit, setCustomTranslit] = useState('');
  const chimeRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    window.adhanApi
      .getIstighfarStats()
      .then(setStats)
      .catch(() => undefined);
  }, []);

  const allPhrases = useMemo<IstighfarPhrase[]>(
    () => [...PRESET_ISTIGHFAR_PHRASES, ...(stats.customPhrases ?? [])],
    [stats.customPhrases],
  );

  const activePhrase = useMemo(
    () => allPhrases.find((p) => p.id === stats.activePhraseId) ?? allPhrases[0],
    [allPhrases, stats.activePhraseId],
  );

  const persistStats = useCallback((next: IstighfarStats) => {
    setStats(next);
    window.adhanApi.saveIstighfarStats(next).catch(() => undefined);
  }, []);

  const playTargetChime = useCallback(() => {
    if (!stats.soundOnTarget) return;
    try {
      if (!chimeRef.current) {
        chimeRef.current = new Audio('adhan-media://builtin/adhkar-chime.wav');
      }
      chimeRef.current.currentTime = 0;
      chimeRef.current.volume = 0.45;
      void chimeRef.current.play().catch(() => undefined);
    } catch {
      // ignore
    }
  }, [stats.soundOnTarget]);

  const handleIncrement = useCallback(() => {
    setConfirmReset(false);
    setStats((prev) => {
      const nextCount = prev.currentCount + 1;
      const next: IstighfarStats = {
        ...prev,
        currentCount: nextCount,
        todayTotal: prev.todayTotal + 1,
        allTimeTotal: prev.allTimeTotal + 1,
        byPhrase: {
          ...prev.byPhrase,
          [prev.activePhraseId]: (prev.byPhrase[prev.activePhraseId] ?? 0) + 1,
        },
      };
      window.adhanApi.saveIstighfarStats(next).catch(() => undefined);

      if (prev.targetCount > 0 && nextCount === prev.targetCount) {
        setJustCompleted(true);
        playTargetChime();
        setTimeout(() => setJustCompleted(false), 2200);
      }
      return next;
    });
  }, [playTargetChime]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleIncrement();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleIncrement]);

  const handleSelectPhrase = (phrase: IstighfarPhrase) => {
    persistStats({
      ...stats,
      activePhraseId: phrase.id,
      targetCount: phrase.defaultTarget,
      currentCount: 0,
    });
    setConfirmReset(false);
  };

  const handleConfirmReset = () => {
    persistStats({ ...stats, currentCount: 0 });
    setConfirmReset(false);
  };

  const handleAddCustomPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    const text = customAr.trim();
    if (!text) return;
    const newPhrase: IstighfarPhrase = {
      id: `custom-${Date.now()}`,
      textAr: text,
      transliteration: customTranslit.trim() || 'Custom Dhikr',
      meaningEn: 'Custom remembrance phrase',
      defaultTarget: 33,
      isCustom: true,
    };
    persistStats({
      ...stats,
      activePhraseId: newPhrase.id,
      currentCount: 0,
      targetCount: 33,
      customPhrases: [...stats.customPhrases, newPhrase],
    });
    setCustomAr('');
    setCustomTranslit('');
    setAddingCustom(false);
  };

  const handleDeleteCustom = (id: string) => {
    const nextCustom = stats.customPhrases.filter((p) => p.id !== id);
    const nextActive =
      stats.activePhraseId === id ? PRESET_ISTIGHFAR_PHRASES[0].id : stats.activePhraseId;
    persistStats({
      ...stats,
      activePhraseId: nextActive,
      customPhrases: nextCustom,
      currentCount: stats.activePhraseId === id ? 0 : stats.currentCount,
    });
  };

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  const inputSurface = isDark
    ? 'bg-black border-white/15 text-white placeholder:text-zinc-500 focus:border-white/40'
    : 'bg-zinc-50 border-black/15 text-zinc-900 placeholder:text-zinc-400 focus:border-black';

  const progress =
    stats.targetCount > 0 ? Math.min(1, stats.currentCount / stats.targetCount) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="space-y-5">
      {/* Main Counter Stage */}
      <section className={`rounded-3xl border p-6 md:p-8 shadow-xl ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-current/10">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] opacity-55 font-semibold">
              Daily Remembrance & Forgiveness
            </div>
            <h1 className="font-editorial text-2xl font-bold flex items-center gap-2.5 mt-0.5">
              <Sparkles className="w-5 h-5" />
              <span>Istighfar & Tasbih Counter</span>
              <span dir="rtl" className="font-arabic text-xl opacity-80">
                قسم الاستغفار والتسبيح
              </span>
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => persistStats({ ...stats, soundOnTarget: !stats.soundOnTarget })}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
              title="Toggle subtle chime when target is reached"
            >
              {stats.soundOnTarget ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 opacity-60" />
              )}
              <span>Target Chime</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
          {/* Active Phrase & Goal Controls */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-current/12 p-5 space-y-3">
              <div
                dir="rtl"
                lang="ar"
                className="font-sacred text-2xl md:text-3xl leading-relaxed text-right"
              >
                {activePhrase.textAr}
              </div>
              <div className="text-xs font-medium opacity-75">{activePhrase.transliteration}</div>
              <div className="text-xs opacity-60 leading-relaxed">{activePhrase.meaningEn}</div>
            </div>

            {/* Target Goal Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold opacity-65 mr-1">Target Goal:</span>
              {TARGET_OPTIONS.map((t) => (
                <button
                  key={t}
                  onClick={() => persistStats({ ...stats, targetCount: t })}
                  className={`px-3 py-1 rounded-xl border text-xs font-mono font-semibold transition ${
                    stats.targetCount === t ? primaryBtn : secondaryBtn
                  }`}
                >
                  {t === 0 ? '∞' : t}
                </button>
              ))}
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-current/12 p-3.5">
                <div className="text-[11px] uppercase tracking-wider opacity-55 font-semibold">
                  Today
                </div>
                <div className="font-mono text-2xl font-bold mt-1 tabular-nums">
                  {stats.todayTotal}
                </div>
              </div>
              <div className="rounded-2xl border border-current/12 p-3.5">
                <div className="text-[11px] uppercase tracking-wider opacity-55 font-semibold">
                  This Phrase
                </div>
                <div className="font-mono text-2xl font-bold mt-1 tabular-nums">
                  {stats.byPhrase[stats.activePhraseId] ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-current/12 p-3.5">
                <div className="text-[11px] uppercase tracking-wider opacity-55 font-semibold">
                  All-Time
                </div>
                <div className="font-mono text-2xl font-bold mt-1 tabular-nums">
                  {stats.allTimeTotal}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Tap Ring */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center gap-4">
            <button
              onClick={handleIncrement}
              className={`relative w-52 h-52 rounded-full flex flex-col items-center justify-center transition active:scale-95 select-none ${
                isDark
                  ? 'bg-black border border-white/15 hover:border-white/35 shadow-[0_0_50px_rgba(255,255,255,0.06)]'
                  : 'bg-zinc-50 border border-black/15 hover:border-black/35 shadow-lg'
              }`}
              title="Tap or press Spacebar to increment"
            >
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 200 200">
                <circle
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'}
                  strokeWidth="6"
                />
                {stats.targetCount > 0 && (
                  <circle
                    cx="100"
                    cy="100"
                    r={radius}
                    fill="none"
                    stroke={isDark ? '#ffffff' : '#09090b'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-200"
                  />
                )}
              </svg>

              <span className="font-mono text-5xl font-bold tabular-nums">
                {stats.currentCount}
              </span>
              <span className="text-xs opacity-60 mt-1 font-mono">
                {stats.targetCount > 0 ? `/ ${stats.targetCount}` : 'Tap or Space'}
              </span>
              {justCompleted && (
                <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-current/10">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Target Reached</span>
                </span>
              )}
            </button>

            <div className="flex items-center gap-2">
              {!confirmReset ? (
                <button
                  onClick={() => setConfirmReset(true)}
                  disabled={stats.currentCount === 0}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 transition ${secondaryBtn}`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Counter</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span className="opacity-75">Reset session?</span>
                  <button
                    onClick={handleConfirmReset}
                    className={`px-3 py-1 rounded-lg font-semibold ${primaryBtn}`}
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className={`px-3 py-1 rounded-lg border ${secondaryBtn}`}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            <div className="text-[11px] opacity-50">Tip: Press Spacebar anywhere on this page to count.</div>
          </div>
        </div>
      </section>

      {/* Phrases Selector + Custom Phrase */}
      <section className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider opacity-75">
            Istighfar & Tasbih Phrases
          </h2>
          <button
            onClick={() => setAddingCustom((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Dhikr</span>
          </button>
        </div>

        {addingCustom && (
          <form
            onSubmit={handleAddCustomPhrase}
            className="rounded-xl border border-current/15 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                dir="rtl"
                value={customAr}
                onChange={(e) => setCustomAr(e.target.value)}
                placeholder="اكتب الذكر أو الاستغفار بالعربية..."
                className={`px-3 py-2 rounded-xl border text-sm outline-none font-arabic ${inputSurface}`}
                required
              />
              <input
                type="text"
                value={customTranslit}
                onChange={(e) => setCustomTranslit(e.target.value)}
                placeholder="Optional note or transliteration..."
                className={`px-3 py-2 rounded-xl border text-sm outline-none ${inputSurface}`}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingCustom(false)}
                className={`px-3 py-1.5 rounded-xl border text-xs ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button type="submit" className={`px-4 py-1.5 rounded-xl text-xs font-semibold ${primaryBtn}`}>
                Save Phrase
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {allPhrases.map((phrase) => {
            const active = phrase.id === stats.activePhraseId;
            return (
              <div
                key={phrase.id}
                onClick={() => handleSelectPhrase(phrase)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSelectPhrase(phrase);
                }}
                className={`cursor-pointer rounded-xl border p-3.5 flex items-start justify-between gap-3 transition ${
                  active
                    ? isDark
                      ? 'bg-white text-black border-white shadow'
                      : 'bg-black text-white border-black shadow'
                    : isDark
                      ? 'border-white/10 hover:border-white/25 hover:bg-white/5'
                      : 'border-black/10 hover:border-black/25 hover:bg-black/5'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div dir="rtl" className="font-sacred text-base font-bold leading-relaxed">
                    {phrase.textAr}
                  </div>
                  <div className="text-[11px] opacity-65 truncate">{phrase.transliteration}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full border border-current/20">
                    {stats.byPhrase[phrase.id] ?? 0}
                  </span>
                  {phrase.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCustom(phrase.id);
                      }}
                      className="p-1 rounded hover:bg-current/15"
                      title="Delete custom phrase"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Download,
  Headphones,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QURAN_RECITERS, SURAHS } from '../../../shared/quran';
import type { RevelationType } from '../../../shared/types';
import { TajweedMushafView } from '../components/TajweedMushafView';
import { makeDownloadKey, type QuranAudioController } from '../hooks/useQuranAudio';

interface Props {
  quran: QuranAudioController;
  isDark: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const QuranPage: React.FC<Props> = ({ quran, isDark }) => {
  const [subMode, setSubMode] = useState<'audio' | 'mushaf'>('audio');
  const [search, setSearch] = useState('');
  const [revFilter, setRevFilter] = useState<'all' | RevelationType>('all');

  const filteredSurahs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SURAHS.filter((s) => {
      if (revFilter !== 'all' && s.revelationType !== revFilter) return false;
      if (!q) return true;
      return (
        String(s.number) === q ||
        s.nameEn.toLowerCase().includes(q) ||
        s.meaningEn.toLowerCase().includes(q) ||
        s.nameAr.includes(search.trim())
      );
    });
  }, [revFilter, search]);

  const stageSurface = isDark
    ? 'bg-black border-white/15 text-white'
    : 'bg-[#09090b] border-black text-white';

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-black border-white/15 text-white placeholder:text-zinc-500 focus:border-white/40'
    : 'bg-zinc-50 border-black/15 text-zinc-900 placeholder:text-zinc-400 focus:border-black';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  const progressPct = quran.duration > 0 ? Math.min(100, (quran.currentTime / quran.duration) * 100) : 0;
  const currentDlKey = makeDownloadKey(quran.reciter.id, quran.surah.number);
  const currentDlState = quran.downloadStates[currentDlKey];
  const downloadedCount = Object.keys(quran.downloadEntries).length;

  return (
    <div className="space-y-5">
      {/* Sub-mode Switcher: Audio Recitations vs Warsh Tajweed Mushaf */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubMode('audio')}
            className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 transition ${
              subMode === 'audio' ? primaryBtn : secondaryBtn
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span>Audio & Offline Downloads</span>
            <span dir="rtl" className="font-arabic text-xs opacity-75 hidden sm:inline">
              التلاوات الصوتية
            </span>
          </button>

          <button
            onClick={() => setSubMode('mushaf')}
            className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 transition ${
              subMode === 'mushaf' ? primaryBtn : secondaryBtn
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Tajweed Mushaf (Warsh)</span>
            <span dir="rtl" className="font-arabic text-xs opacity-75 hidden sm:inline">
              مصحف التجويد — ورش
            </span>
          </button>
        </div>

        {/* Offline Audio Cache Summary */}
        <div
          className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-xs ${cardSurface}`}
        >
          <span className="opacity-70">
            Offline Audio: <strong>{downloadedCount}</strong> Surahs ·{' '}
            <span className="font-mono">{formatBytes(quran.totalDownloadedBytes)}</span>
          </span>
          {downloadedCount > 0 && (
            <button
              onClick={() => void quran.clearAllDownloads()}
              className="px-2 py-0.5 rounded-lg border border-current/20 hover:bg-current/10 text-[11px] font-semibold flex items-center gap-1 transition"
              title="Clear all downloaded Quran MP3s"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {subMode === 'mushaf' ? (
        <TajweedMushafView isDark={isDark} initialSurah={quran.surah.number} />
      ) : (
        <div className="space-y-6">
          {/* Now Playing Monochrome Stage */}
          <section
            className={`relative overflow-hidden rounded-3xl border p-6 md:p-7 shadow-2xl ${stageSurface}`}
          >
            <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-zinc-400 font-semibold">
                  <span>Holy Quran Audio</span>
                  <span>·</span>
                  <span>Surah {quran.surah.number} of 114</span>
                  <span>·</span>
                  <span>{quran.surah.revelationType}</span>
                  <span>·</span>
                  <span>{quran.surah.ayahCount} Verses</span>
                  <span>·</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-white">
                    {quran.isPlayingOffline ? 'Offline Local File' : 'Online Stream'}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-4 pt-1">
                  <h1 className="font-editorial text-3xl md:text-4xl font-bold text-white">
                    {quran.surah.nameEn}
                  </h1>
                  <span className="text-base text-zinc-400">{quran.surah.meaningEn}</span>
                  <span
                    className="font-sacred text-2xl md:text-3xl text-zinc-200 ml-auto lg:ml-2"
                    dir="rtl"
                  >
                    سُورَةُ {quran.surah.nameAr}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300 pt-1">
                  <span className="font-semibold text-white">{quran.reciter.nameEn}</span>
                  <span className="text-zinc-500">·</span>
                  <span className="font-sacred text-sm text-zinc-300" dir="rtl">
                    {quran.reciter.nameAr}
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-zinc-400">{quran.reciter.style}</span>
                  {quran.status === 'loading' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-white text-[11px]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Buffering...
                    </span>
                  )}
                  {quran.status === 'paused' && quran.currentTime > 3 && (
                    <span className="px-2.5 py-0.5 rounded-full border border-white/15 text-zinc-300 text-[11px] font-mono">
                      Saved at {formatAudioTime(quran.currentTime)}
                    </span>
                  )}
                </div>
              </div>

              {/* Primary Transport Controls + Current Surah Offline Action */}
              <div className="flex items-center gap-3 shrink-0">
                {currentDlState?.status === 'downloaded' ? (
                  <button
                    onClick={() => void quran.deleteDownload(quran.reciter.id, quran.surah.number)}
                    className="px-3 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition"
                    title="Downloaded offline — click to remove"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Offline</span>
                  </button>
                ) : currentDlState?.status === 'downloading' ? (
                  <button
                    onClick={() => void quran.cancelDownload(quran.reciter.id, quran.surah.number)}
                    className="px-3 py-2 rounded-xl border border-white/25 bg-white/10 text-xs font-mono flex items-center gap-1.5"
                    title="Cancel download"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{currentDlState.progress}%</span>
                    <X className="w-3 h-3 opacity-70" />
                  </button>
                ) : (
                  <button
                    onClick={() => void quran.downloadSurah(quran.reciter.id, quran.surah.number)}
                    className="px-3 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5 transition"
                    title="Download Surah for offline playback"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save Offline</span>
                  </button>
                )}

                <button
                  onClick={quran.playPrevSurah}
                  className="w-10 h-10 rounded-full border border-white/20 hover:bg-white/10 flex items-center justify-center transition"
                  title="Previous Surah"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  onClick={quran.togglePlayPause}
                  className="w-14 h-14 rounded-full bg-white text-black hover:bg-zinc-200 flex items-center justify-center shadow-lg transition"
                  title={quran.status === 'playing' ? 'Pause' : 'Play'}
                >
                  {quran.status === 'loading' ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : quran.status === 'playing' ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  onClick={quran.playNextSurah}
                  className="w-10 h-10 rounded-full border border-white/20 hover:bg-white/10 flex items-center justify-center transition"
                  title="Next Surah"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Seek / Progress Bar */}
            <div className="mt-6 space-y-2">
              <div className="relative h-5 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden relative">
                  <div
                    className="absolute inset-y-0 left-0 bg-white/25 transition-all"
                    style={{ width: `${Math.round(quran.bufferedFraction * 100)}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-white transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={quran.duration > 0 ? quran.duration : 100}
                  step={1}
                  value={quran.duration > 0 ? quran.currentTime : 0}
                  disabled={quran.duration <= 0}
                  onChange={(e) => quran.seekTo(Number(e.target.value))}
                  aria-label="Seek Surah progress"
                  className="absolute inset-0 w-full opacity-0 cursor-pointer disabled:cursor-default"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-400">
                <div className="font-mono tabular-nums text-zinc-200">
                  {formatAudioTime(quran.currentTime)} /{' '}
                  {quran.duration > 0 ? formatAudioTime(quran.duration) : '--:--'}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Playback Speed */}
                  <div className="flex items-center gap-1 bg-white/5 rounded-lg p-0.5 border border-white/10">
                    {SPEED_OPTIONS.map((rate) => (
                      <button
                        key={rate}
                        onClick={() => quran.setPlaybackRate(rate)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono transition ${
                          quran.prefs.playbackRate === rate
                            ? 'bg-white text-black font-bold'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>

                  {/* Repeat Surah */}
                  <button
                    onClick={quran.toggleRepeatSurah}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition ${
                      quran.prefs.repeatSurah
                        ? 'bg-white text-black border-white font-semibold'
                        : 'border-white/15 text-zinc-300 hover:bg-white/10'
                    }`}
                    title="Repeat current Surah"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Repeat</span>
                  </button>

                  {/* Auto-Play Next */}
                  <button
                    onClick={quran.toggleAutoPlayNext}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition ${
                      quran.prefs.autoPlayNext
                        ? 'bg-white text-black border-white font-semibold'
                        : 'border-white/15 text-zinc-300 hover:bg-white/10'
                    }`}
                    title="Auto-play next Surah"
                  >
                    <ListMusic className="w-3.5 h-3.5" />
                    <span>Auto-Next</span>
                  </button>

                  {/* Volume & Mute */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={quran.toggleMute}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-200 transition"
                      title={quran.prefs.muted ? 'Unmute' : 'Mute'}
                    >
                      {quran.prefs.muted || quran.prefs.volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={quran.prefs.muted ? 0 : quran.prefs.volume}
                      onChange={(e) => quran.setVolume(Number(e.target.value))}
                      aria-label="Quran playback volume"
                      className="w-20 accent-white cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {quran.errorMessage && (
              <div className="mt-4 rounded-xl border border-white/25 bg-white/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-zinc-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{quran.errorMessage}</span>
                </div>
                <button
                  onClick={quran.retryStream}
                  className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold flex items-center gap-1.5 hover:bg-zinc-200 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}
          </section>

          {/* Reciter (Qari) Selector */}
          <section className={`rounded-2xl border p-5 space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider opacity-75">
                Select Reciter (Qari)
              </h2>
              <span className="text-xs opacity-50">{QURAN_RECITERS.length} Reciters</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {QURAN_RECITERS.map((rec) => {
                const active = rec.id === quran.reciter.id;
                return (
                  <button
                    key={rec.id}
                    onClick={() => quran.selectReciter(rec.id, true)}
                    className={`text-left rounded-xl border p-3 transition ${
                      active
                        ? isDark
                          ? 'bg-white text-black border-white shadow'
                          : 'bg-black text-white border-black shadow'
                        : isDark
                          ? 'border-white/10 hover:border-white/25 hover:bg-white/5'
                          : 'border-black/10 hover:border-black/25 hover:bg-black/5'
                    }`}
                  >
                    <div className="font-semibold text-sm truncate">{rec.nameEn}</div>
                    <div className="font-sacred text-sm opacity-75 truncate" dir="rtl">
                      {rec.nameAr}
                    </div>
                    <div className="text-[11px] opacity-60 mt-1 truncate">
                      {rec.origin} · {rec.style}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 114 Surahs Directory with Per-Surah Offline Downloads */}
          <section className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 absolute top-3 left-3.5 opacity-45" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Surah by number (1–114), English name, meaning, or Arabic title..."
                  className={`w-full pl-10 pr-4 py-2 rounded-xl border outline-none text-sm transition ${inputSurface}`}
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['all', 'All (114)'],
                    ['Meccan', 'Meccan'],
                    ['Medinan', 'Medinan'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setRevFilter(val)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      revFilter === val
                        ? isDark
                          ? 'bg-white text-black border-white'
                          : 'bg-black text-white border-black'
                        : isDark
                          ? 'border-white/15 text-zinc-400 hover:text-white'
                          : 'border-black/15 text-zinc-600 hover:text-black'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredSurahs.map((s) => {
                const active = s.number === quran.surah.number;
                const isPlayingThis = active && quran.status === 'playing';
                const dlKey = makeDownloadKey(quran.reciter.id, s.number);
                const dl = quran.downloadStates[dlKey];

                return (
                  <div
                    key={s.number}
                    onClick={() => quran.selectSurah(s.number, true)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        quran.selectSurah(s.number, true);
                      }
                    }}
                    className={`cursor-pointer text-left rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2 transition ${
                      active
                        ? isDark
                          ? 'bg-white text-black border-white shadow-md'
                          : 'bg-black text-white border-black shadow-md'
                        : isDark
                          ? 'border-white/10 hover:border-white/25 hover:bg-white/[0.04]'
                          : 'border-black/10 hover:border-black/25 hover:bg-black/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                          active
                            ? isDark
                              ? 'border-black/20 bg-black/10'
                              : 'border-white/25 bg-white/10'
                            : 'border-current/15 opacity-75'
                        }`}
                      >
                        {isPlayingThis ? '▶' : s.number}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{s.nameEn}</div>
                        <div className="text-[11px] opacity-65 truncate">
                          {s.meaningEn} · {s.ayahCount} vv
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-sacred text-base opacity-90" dir="rtl">
                        {s.nameAr}
                      </span>

                      {dl?.status === 'downloaded' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void quran.deleteDownload(quran.reciter.id, s.number);
                          }}
                          className="p-1.5 rounded-lg border border-current/20 hover:bg-current/15 transition"
                          title={`Downloaded (${formatBytes(dl.sizeBytes ?? 0)}) — click to delete`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : dl?.status === 'downloading' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void quran.cancelDownload(quran.reciter.id, s.number);
                          }}
                          className="px-1.5 py-1 rounded-lg border border-current/20 text-[10px] font-mono flex items-center gap-1"
                          title="Downloading — click to cancel"
                        >
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{dl.progress}%</span>
                        </button>
                      ) : dl?.status === 'error' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void quran.downloadSurah(quran.reciter.id, s.number);
                          }}
                          className="p-1.5 rounded-lg border border-red-400/40 text-red-400 hover:bg-red-500/10 transition"
                          title={dl.error ? `Retry (${dl.error})` : 'Retry download'}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void quran.downloadSurah(quran.reciter.id, s.number);
                          }}
                          className="p-1.5 rounded-lg border border-current/15 opacity-70 hover:opacity-100 hover:bg-current/10 transition"
                          title="Download Surah for offline listening"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

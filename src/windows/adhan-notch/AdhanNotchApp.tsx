import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Square, X, Sparkles, Clock } from 'lucide-react';
import { ADHKAR_CATEGORY_LABELS, PRAYER_LABELS, UI_STRINGS, formatDigits } from '../../shared/i18n';
import { formatDuration } from '../../shared/prayer';
import type { AdhanNotchState, AppSettings, CountdownState } from '../../shared/types';

export const AdhanNotchApp: React.FC = () => {
  const [state, setState] = useState<AdhanNotchState>({ kind: 'hidden' });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [iqamaMs, setIqamaMs] = useState<number | null>(null);
  const [bars, setBars] = useState<number[]>(() => Array(14).fill(0.18));

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const chimeAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopAllAudio = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (chimeAudioRef.current) {
      chimeAudioRef.current.pause();
      chimeAudioRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    gainNodeRef.current = null;
    analyserRef.current = null;
    setBars(Array(14).fill(0.18));
  };

  useEffect(() => {
    window.adhanApi.getBootstrap().then((boot) => {
      setSettings(boot.settings);
      setState(boot.notchState);
      if (boot.countdown.iqamaActive) {
        setIqamaMs(boot.countdown.iqamaActive.remainingMs);
      }
    });

    const unsubNotch = window.adhanApi.onAdhanNotchState((next) => {
      setState(next);
    });
    const unsubSettings = window.adhanApi.onSettingsChanged(({ settings: s }) => {
      setSettings(s);
    });
    const unsubTick = window.adhanApi.onStateTick((tick: { countdown: CountdownState }) => {
      setIqamaMs(tick.countdown.iqamaActive ? tick.countdown.iqamaActive.remainingMs : null);
    });

    return () => {
      unsubNotch();
      unsubSettings();
      unsubTick();
      stopAllAudio();
    };
  }, []);

  // Audio playback & real-time Web Audio waveform when state.kind === 'adhan'
  useEffect(() => {
    if (state.kind !== 'adhan') {
      if (audioRef.current) {
        stopAllAudio();
      }
      if (state.kind === 'adhkar' && state.playSoftSound) {
        const chime = new Audio('adhan-media://builtin/adhkar-chime.wav');
        chime.volume = Math.min(1, (settings?.adhan.volume ?? 0.7) * 0.65);
        chimeAudioRef.current = chime;
        chime.play().catch(() => undefined);
      }
      return;
    }

    // If already playing same adhan and only mute changed, adjust gain without restarting
    if (audioRef.current && gainNodeRef.current && audioCtxRef.current) {
      const targetVol = state.muted ? 0 : state.volume;
      gainNodeRef.current.gain.setTargetAtTime(targetVol, audioCtxRef.current.currentTime, 0.08);
      return;
    }

    stopAllAudio();

    const scope = state.voice.isCustom ? 'custom' : 'builtin';
    const mediaUrl = `adhan-media://${scope}/${encodeURIComponent(state.voice.file)}`;
    const audio = new Audio(mediaUrl);
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audio);
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;

      const fadeSec = Math.max(0, state.fadeInSeconds);
      const targetGain = state.muted ? 0 : Math.max(0, Math.min(1, state.volume));
      if (fadeSec > 0 && targetGain > 0) {
        gain.gain.setValueAtTime(0.01, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + fadeSec);
      } else {
        gain.gain.setValueAtTime(targetGain, ctx.currentTime);
      }

      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      analyserRef.current = analyser;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const updateWave = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(freqData);
        const nextBars: number[] = [];
        for (let i = 0; i < 14; i++) {
          const val = freqData[i % freqData.length] / 255;
          nextBars.push(Math.max(0.16, Math.min(1, val * 1.35)));
        }
        setBars(nextBars);
        rafRef.current = requestAnimationFrame(updateWave);
      };
      rafRef.current = requestAnimationFrame(updateWave);
    } catch {
      audio.volume = state.muted ? 0 : state.volume;
    }

    audio.addEventListener('ended', () => {
      stopAllAudio();
      window.adhanApi.notifyAdhanAudioEnded().catch(() => undefined);
    });

    audio.addEventListener('error', () => {
      stopAllAudio();
      window.adhanApi.notifyAdhanAudioEnded().catch(() => undefined);
    });

    audio.play().catch(() => {
      // Fallback if autoplay blocked
    });
  }, [state]);

  const lang = settings?.general.language ?? 'ar';
  const digits = settings?.general.digitStyle ?? 'western';
  const t = UI_STRINGS[lang];
  const isRtl = lang === 'ar';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [isRtl, lang]);

  const visible = state.kind !== 'hidden';

  const onEnterPill = () => {
    window.adhanApi.setNotchIgnoreMouseEvents('adhan', false).catch(() => undefined);
  };
  const onLeavePill = () => {
    window.adhanApi.setNotchIgnoreMouseEvents('adhan', true).catch(() => undefined);
  };

  let sizeClass = 'w-[140px] h-[32px] opacity-0 scale-90 -translate-y-4 pointer-events-none';
  if (state.kind === 'adhan') {
    sizeClass = 'w-[490px] min-h-[154px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'dua') {
    sizeClass = 'w-[510px] min-h-[178px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'pre_adhan') {
    sizeClass = 'w-[390px] min-h-[68px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'adhkar') {
    sizeClass = 'w-[470px] min-h-[108px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  }

  return (
    <div className="w-screen h-screen flex justify-center items-start bg-transparent pt-1">
      <div
        onMouseEnter={visible ? onEnterPill : undefined}
        onMouseLeave={visible ? onLeavePill : undefined}
        className={`notch-spring relative rounded-[28px] bg-[#060b09]/95 text-white border border-emerald-500/35 shadow-[0_18px_48px_rgba(0,0,0,0.68)] backdrop-blur-xl px-5 py-3.5 overflow-hidden ${sizeClass}`}
      >
        {/* Subtle top Algerian emerald glow strip */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent" />

        {state.kind === 'pre_adhan' && (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-emerald-200">
                  {t.preAdhanText} {PRAYER_LABELS[state.prayer][lang]}
                </div>
                <div className="text-xs text-zinc-300">
                  {state.cityLabel} • {state.timeFormatted} •{' '}
                  {formatDigits(state.minutesRemaining, digits)} {t.minutesUnit}
                </div>
              </div>
            </div>
            <button
              onClick={() => window.adhanApi.dismissNotch()}
              className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
              title={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {state.kind === 'adhan' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-emerald-300/90 font-semibold">
                  {state.cityLabel} • {state.timeFormatted}
                </div>
                <h2 className="font-sacred text-xl font-bold text-white mt-0.5 leading-snug">
                  {state.isFriday && state.prayer === 'dhuhr'
                    ? 'حان وقت صلاة الجمعة'
                    : `حان الآن موعد أذان ${PRAYER_LABELS[state.prayer].ar}`}
                </h2>
                {state.prayer === 'fajr' && (
                  <div className="font-sacred text-sm text-amber-300 mt-0.5">
                    الصلاة خير من النوم
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => window.adhanApi.toggleMuteAdhan()}
                  className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition"
                  title={state.muted ? t.unmute : t.mute}
                >
                  {state.muted ? <VolumeX className="w-3.5 h-3.5 text-amber-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
                  <span>{state.muted ? t.unmute : t.mute}</span>
                </button>
                <button
                  onClick={() => window.adhanApi.stopAdhan()}
                  className="px-2.5 py-1.5 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-100 text-xs font-medium flex items-center gap-1.5 transition"
                  title={t.stop}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{t.stop}</span>
                </button>
              </div>
            </div>

            {/* Live Audio Waveform */}
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/10">
              <div className="flex items-end gap-1 h-7 flex-1 justify-center">
                {bars.map((v, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      state.muted ? 'bg-zinc-600' : 'bg-gradient-to-t from-emerald-600 to-emerald-300'
                    }`}
                    style={{ height: `${Math.round((state.muted ? 0.16 : v) * 26)}px` }}
                  />
                ))}
              </div>
              {state.iqamaMinutes > 0 && (
                <div className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-200 shrink-0">
                  {t.iqamaIn} {formatDigits(state.iqamaMinutes, digits)} {t.minutesUnit}
                </div>
              )}
            </div>
          </div>
        )}

        {state.kind === 'dua' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {ADHKAR_CATEGORY_LABELS.after_adhan[lang]}
              </span>
              <div className="flex items-center gap-2">
                {iqamaMs !== null && iqamaMs > 0 && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
                    {t.iqamaIn} {formatDuration(iqamaMs, true, digits)}
                  </span>
                )}
                <button
                  onClick={() => window.adhanApi.dismissNotch()}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <p className="font-sacred text-[17px] text-white text-center leading-relaxed px-1">
              {state.dua.textAr}
            </p>
            <div className="text-[11px] text-emerald-200/75 text-center">
              {state.dua.source}
            </div>
          </div>
        )}

        {state.kind === 'adhkar' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-emerald-300">
                {ADHKAR_CATEGORY_LABELS[state.item.category][lang]}
                {state.item.repetitions > 1
                  ? ` (${formatDigits(state.item.repetitions, digits)}×)`
                  : ''}
              </span>
              <button
                onClick={() => window.adhanApi.dismissNotch()}
                className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
                title={t.close}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="font-sacred text-[16px] text-white leading-relaxed">
              {state.item.textAr}
            </p>
            <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2">
              <span>{state.item.source}</span>
              {lang !== 'ar' && (state.item.textFr || state.item.textEn) && (
                <span className="truncate max-w-[230px] text-zinc-300">
                  {lang === 'fr' ? state.item.textFr : state.item.textEn}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

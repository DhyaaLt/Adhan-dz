import React, { useEffect, useRef, useState } from 'react';
import { AlarmClock, Clock, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react';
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
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';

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

  useEffect(() => {
    if (state.kind !== 'adhan' || state.notificationMode === 'notification') {
      if (audioRef.current) {
        stopAllAudio();
      }
      if (state.kind === 'adhkar' && state.playSoftSound) {
        const chime = new Audio('adhan-media://builtin/adhkar-chime.wav');
        chime.volume = Math.min(1, (settings?.adhan.volume ?? 0.7) * 0.6);
        chimeAudioRef.current = chime;
        chime.play().catch(() => undefined);
      }
      return;
    }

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

    audio.play().catch(() => undefined);
  }, [settings?.adhan.volume, state]);

  const handleStopWithFade = () => {
    if (
      state.kind === 'adhan' &&
      state.fadeOutEnabled &&
      gainNodeRef.current &&
      audioCtxRef.current &&
      !state.muted
    ) {
      const fadeSec = Math.max(0.2, Math.min(2, state.fadeOutSeconds));
      gainNodeRef.current.gain.setTargetAtTime(0.001, audioCtxRef.current.currentTime, fadeSec / 3);
      setTimeout(() => {
        stopAllAudio();
        window.adhanApi.stopAdhan().catch(() => undefined);
      }, Math.min(450, Math.round(fadeSec * 250)));
      return;
    }
    stopAllAudio();
    window.adhanApi.stopAdhan().catch(() => undefined);
  };

  const digits = settings?.general.digitStyle ?? 'western';
  const visible = state.kind !== 'hidden';

  const onEnterPill = () => {
    window.adhanApi.setNotchIgnoreMouseEvents('adhan', false).catch(() => undefined);
  };
  const onLeavePill = () => {
    window.adhanApi.setNotchIgnoreMouseEvents('adhan', true).catch(() => undefined);
  };

  let sizeClass = 'w-[140px] h-[32px] opacity-0 scale-90 -translate-y-4 pointer-events-none';
  if (state.kind === 'adhan') {
    sizeClass = 'w-[515px] min-h-[160px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'dua') {
    sizeClass = 'w-[520px] min-h-[180px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'pre_adhan') {
    sizeClass = 'w-[430px] min-h-[72px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  } else if (state.kind === 'adhkar') {
    sizeClass = 'w-[480px] min-h-[116px] opacity-100 scale-100 translate-y-2 pointer-events-auto';
  }

  return (
    <div className="w-screen h-screen flex justify-center items-start bg-transparent pt-1">
      <div
        onMouseEnter={visible ? onEnterPill : undefined}
        onMouseLeave={visible ? onLeavePill : undefined}
        className={`notch-spring relative rounded-[26px] bg-[#050506]/96 text-white border border-white/22 shadow-[0_20px_52px_rgba(0,0,0,0.8)] backdrop-blur-xl px-5 py-3.5 overflow-hidden ${sizeClass}`}
      >
        <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />

        {state.kind === 'pre_adhan' && (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">
                  {UI_STRINGS.preAdhanText} {PRAYER_LABELS[state.prayer]}
                </div>
                <div className="text-xs text-zinc-400 font-mono truncate">
                  {state.cityLabel} · {state.timeFormatted} · {formatDigits(state.minutesRemaining, digits)}{' '}
                  {UI_STRINGS.minutesUnit}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => void window.adhanApi.snoozeAdhan(5)}
                className="px-2.5 py-1 rounded-full border border-white/20 hover:bg-white/12 text-[11px] font-semibold flex items-center gap-1 transition"
                title="Snooze 5 minutes"
              >
                <AlarmClock className="w-3 h-3" />
                <span>{UI_STRINGS.snooze5m}</span>
              </button>
              <button
                onClick={() => void window.adhanApi.dismissNotch()}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
                title={UI_STRINGS.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {state.kind === 'adhan' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-mono">
                  {state.cityLabel} · {state.timeFormatted}
                </div>
                <h2 className="font-editorial text-xl font-bold text-white mt-0.5 leading-snug">
                  {state.isFriday && state.prayer === 'dhuhr'
                    ? UI_STRINGS.jummahTitle
                    : `${UI_STRINGS.nowAdhanFor} ${PRAYER_LABELS[state.prayer]}`}
                </h2>
                {state.prayer === 'fajr' && (
                  <div className="text-xs text-zinc-300 mt-0.5 italic">{UI_STRINGS.fajrTagline}</div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {state.notificationMode !== 'notification' && (
                  <button
                    onClick={() => void window.adhanApi.toggleMuteAdhan()}
                    className="px-2.5 py-1.5 rounded-full border border-white/20 hover:bg-white/12 text-xs font-medium flex items-center gap-1 transition"
                    title={state.muted ? UI_STRINGS.unmute : UI_STRINGS.mute}
                  >
                    {state.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{state.muted ? UI_STRINGS.unmute : UI_STRINGS.mute}</span>
                  </button>
                )}

                <button
                  onClick={() => void window.adhanApi.snoozeAdhan(5)}
                  className="px-2.5 py-1.5 rounded-full border border-white/20 hover:bg-white/12 text-xs font-medium flex items-center gap-1 transition"
                  title="Snooze 5 minutes"
                >
                  <AlarmClock className="w-3.5 h-3.5" />
                  <span>5m</span>
                </button>

                <button
                  onClick={handleStopWithFade}
                  className="px-3 py-1.5 rounded-full bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1 transition"
                  title={UI_STRINGS.stop}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{UI_STRINGS.stop}</span>
                </button>
              </div>
            </div>

            {/* Live Monochrome Audio Waveform */}
            <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/12">
              <div className="flex items-end gap-1 h-7 flex-1 justify-center">
                {bars.map((v, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      state.muted || state.notificationMode === 'notification'
                        ? 'bg-zinc-700'
                        : 'bg-gradient-to-t from-zinc-500 to-white'
                    }`}
                    style={{
                      height: `${Math.round(
                        (state.muted || state.notificationMode === 'notification' ? 0.16 : v) * 26,
                      )}px`,
                    }}
                  />
                ))}
              </div>
              {state.iqamaMinutes > 0 && (
                <div className="text-[11px] font-mono px-2.5 py-1 rounded-full border border-white/20 bg-white/8 text-zinc-200 shrink-0">
                  {UI_STRINGS.iqamaIn} {formatDigits(state.iqamaMinutes, digits)} {UI_STRINGS.minutesUnit}
                </div>
              )}
            </div>
          </div>
        )}

        {state.kind === 'dua' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {ADHKAR_CATEGORY_LABELS.after_adhan}
              </span>
              <div className="flex items-center gap-2">
                {iqamaMs !== null && iqamaMs > 0 && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white text-black font-bold">
                    {UI_STRINGS.iqamaIn} {formatDuration(iqamaMs, true, digits)}
                  </span>
                )}
                <button
                  onClick={() => void window.adhanApi.dismissNotch()}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {state.dua.textEn && (
              <p className="text-xs text-zinc-300 leading-relaxed">{state.dua.textEn}</p>
            )}
            <p className="font-sacred text-base text-white text-right leading-relaxed" dir="rtl">
              {state.dua.textAr}
            </p>
            <div className="text-[11px] text-zinc-500">{state.dua.source}</div>
          </div>
        )}

        {state.kind === 'adhkar' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                {ADHKAR_CATEGORY_LABELS[state.item.category]}
                {state.item.repetitions > 1
                  ? ` (${formatDigits(state.item.repetitions, digits)}×)`
                  : ''}
              </span>
              <button
                onClick={() => void window.adhanApi.dismissNotch()}
                className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition"
                title={UI_STRINGS.close}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {state.item.textEn && (
              <p className="text-xs text-zinc-200 leading-relaxed">{state.item.textEn}</p>
            )}
            <p className="font-sacred text-[15px] text-white text-right leading-relaxed" dir="rtl">
              {state.item.textAr}
            </p>
            <div className="text-[11px] text-zinc-500 truncate">{state.item.source}</div>
          </div>
        )}
      </div>
    </div>
  );
};

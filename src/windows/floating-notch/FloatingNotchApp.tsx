import React, { useEffect, useRef, useState } from 'react';
import { PRAYER_LABELS, UI_STRINGS } from '../../shared/i18n';
import { formatDuration, formatTimeAlgiers } from '../../shared/prayer';
import type { AppSettings, ComputedPrayerTimes, CountdownState, PrayerName } from '../../shared/types';

const PRAYER_ORDER: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const FloatingNotchApp: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [today, setToday] = useState<ComputedPrayerTimes | null>(null);
  const [countdown, setCountdown] = useState<CountdownState | null>(null);
  const [expanded, setExpanded] = useState(false);

  const dragRef = useRef<{ active: boolean; startX: number; startY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    moved: false,
  });

  useEffect(() => {
    window.adhanApi.getBootstrap().then((boot) => {
      setSettings(boot.settings);
      setToday(boot.today);
      setCountdown(boot.countdown);
    });

    const unsubTick = window.adhanApi.onStateTick((tick) => {
      setToday(tick.today);
      setCountdown(tick.countdown);
    });
    const unsubSettings = window.adhanApi.onSettingsChanged(({ settings: s }) => {
      setSettings(s);
    });

    return () => {
      unsubTick();
      unsubSettings();
    };
  }, []);

  if (!settings || !countdown || !today || countdown.isSuppressedByAdhan) {
    return null;
  }

  const f = settings.notches.floating;
  if (!f.enabled) return null;

  const lang = settings.general.language;
  const digits = settings.general.digitStyle;
  const t = UI_STRINGS[lang];
  const isRtl = lang === 'ar';

  const resolvedTheme =
    f.theme === 'auto'
      ? settings.general.theme === 'light'
        ? 'light'
        : 'dark'
      : f.theme;

  const isLight = resolvedTheme === 'light';

  const sizeStyles = {
    S: { pill: 'px-3 py-1 text-xs', ring: 18, time: 'text-xs' },
    M: { pill: 'px-4 py-1.5 text-sm', ring: 22, time: 'text-sm' },
    L: { pill: 'px-5 py-2 text-base', ring: 26, time: 'text-base' },
  }[f.size];

  const circumference = 2 * Math.PI * 9;
  const strokeDashoffset = circumference * (1 - countdown.progress);

  const handleMouseEnter = () => {
    setExpanded(true);
    window.adhanApi.setFloatingExpanded(true).catch(() => undefined);
    if (!f.clickThroughLock) {
      window.adhanApi.setNotchIgnoreMouseEvents('floating', false).catch(() => undefined);
    }
  };

  const handleMouseLeave = () => {
    if (!dragRef.current.active) {
      setExpanded(false);
      window.adhanApi.setFloatingExpanded(false).catch(() => undefined);
      window.adhanApi.setNotchIgnoreMouseEvents('floating', true).catch(() => undefined);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || f.clickThroughLock) return;
    dragRef.current = { active: true, startX: e.screenX, startY: e.screenY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || f.mode !== 'floating') return;
    const dx = e.screenX - dragRef.current.startX;
    const dy = e.screenY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      dragRef.current.startX = e.screenX;
      dragRef.current.startY = e.screenY;
      window.adhanApi.moveFloatingNotch(dx, dy, false).catch(() => undefined);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (wasMoved && f.mode === 'floating') {
      window.adhanApi.moveFloatingNotch(0, 0, true).catch(() => undefined);
    } else if (!wasMoved && !f.clickThroughLock) {
      window.adhanApi.openMainWindow().catch(() => undefined);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!f.clickThroughLock) {
      window.adhanApi.showFloatingContextMenu().catch(() => undefined);
    }
  };

  const nextLabel = PRAYER_LABELS[countdown.nextPrayer][lang];
  const remainingText = formatDuration(countdown.remainingMs, f.showSeconds, digits);

  const ringColor = countdown.isAmber ? '#f59e0b' : '#10b981';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="w-screen h-screen flex flex-col items-center justify-start pt-0.5 bg-transparent"
    >
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={handleContextMenu}
        style={{ opacity: f.opacity }}
        className={`notch-spring cursor-pointer rounded-[22px] border backdrop-blur-xl select-none overflow-hidden ${
          f.mode === 'attached' ? 'rounded-t-none rounded-b-[20px]' : ''
        } ${
          isLight
            ? 'bg-white/95 text-slate-900 border-emerald-700/25 shadow-[0_12px_30px_rgba(0,0,0,0.22)]'
            : 'bg-[#070d0b]/95 text-white border-emerald-500/35 shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
        } ${countdown.isPulse ? 'animate-pulse-amber border-amber-400/60' : countdown.isAmber ? 'border-amber-400/50' : ''} ${
          expanded ? 'w-[300px] p-3.5' : 'w-auto'
        }`}
      >
        {/* Compact Pill Row */}
        <div className={`flex items-center justify-between gap-2.5 ${expanded ? 'pb-2.5 border-b border-current/10' : sizeStyles.pill}`}>
          <div className="flex items-center gap-2">
            <svg width={sizeStyles.ring} height={sizeStyles.ring} viewBox="0 0 24 24" className="-rotate-90 shrink-0">
              <circle
                cx="12"
                cy="12"
                r="9"
                fill="none"
                stroke={isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)'}
                strokeWidth="2.5"
              />
              <circle
                cx="12"
                cy="12"
                r="9"
                fill="none"
                stroke={ringColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <span className={`font-semibold ${countdown.isAmber ? 'text-amber-400' : isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
              {nextLabel}
            </span>
          </div>

          <span className={`font-mono font-bold tabular-nums ${sizeStyles.time} ${countdown.isAmber ? 'text-amber-400' : ''}`}>
            {remainingText}
          </span>
        </div>

        {/* Thin progress bar under compact pill */}
        {!expanded && (
          <div className="h-[2px] w-full bg-white/10">
            <div
              className={`h-full transition-all duration-500 ${countdown.isAmber ? 'bg-amber-400' : 'bg-emerald-400'}`}
              style={{ width: `${Math.round(countdown.progress * 100)}%` }}
            />
          </div>
        )}

        {/* Hover Expanded Prayer List */}
        {expanded && (
          <div className="mt-2.5 flex flex-col gap-1">
            {PRAYER_ORDER.map((p) => {
              const isNext = p === countdown.nextPrayer;
              return (
                <div
                  key={p}
                  className={`flex items-center justify-between px-2.5 py-1 rounded-lg text-xs ${
                    isNext
                      ? isLight
                        ? 'bg-emerald-600/15 text-emerald-900 font-bold'
                        : 'bg-emerald-500/20 text-emerald-200 font-bold'
                      : isLight
                        ? 'text-slate-600'
                        : 'text-zinc-300'
                  }`}
                >
                  <span>{PRAYER_LABELS[p][lang]}</span>
                  <span className="font-mono tabular-nums">{formatTimeAlgiers(today.times[p], digits)}</span>
                </div>
              );
            })}
            {countdown.ramadan?.isRamadan && (
              <div className="mt-1 pt-1.5 border-t border-current/10 flex items-center justify-between text-[11px] text-amber-400 font-semibold px-1">
                <span>
                  {countdown.ramadan.nextEvent === 'iftar' ? t.ramadanIftarIn : t.ramadanImsakIn}
                </span>
                <span className="font-mono">{formatDuration(countdown.ramadan.remainingMs, f.showSeconds, digits)}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

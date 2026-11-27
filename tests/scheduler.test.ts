import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PrayerScheduler, type ClockAdapter } from '../electron/scheduler';
import { DEFAULT_CITY, DEFAULT_SETTINGS } from '../src/shared/defaults';
import type { AdhkarItem, AppSettings } from '../src/shared/types';

const adhkarPath = path.resolve(process.cwd(), 'data', 'adhkar.json');
const adhkarItems = JSON.parse(fs.readFileSync(adhkarPath, 'utf8')) as AdhkarItem[];

class FakeClock implements ClockAdapter {
  public currentMs: number;
  private nextId = 1;
  private timeouts = new Map<number, { at: number; fn: () => void }>();
  private intervals = new Map<number, { every: number; nextAt: number; fn: () => void }>();

  constructor(startIso: string) {
    this.currentMs = new Date(startIso).getTime();
  }

  now = () => this.currentMs;

  setTimeout = (fn: () => void, ms: number) => {
    const id = this.nextId++;
    this.timeouts.set(id, { at: this.currentMs + ms, fn });
    return id as unknown as ReturnType<typeof setTimeout>;
  };

  clearTimeout = (id: ReturnType<typeof setTimeout>) => {
    this.timeouts.delete(id as unknown as number);
  };

  setInterval = (fn: () => void, ms: number) => {
    const id = this.nextId++;
    this.intervals.set(id, { every: ms, nextAt: this.currentMs + ms, fn });
    return id as unknown as ReturnType<typeof setInterval>;
  };

  clearInterval = (id: ReturnType<typeof setInterval>) => {
    this.intervals.delete(id as unknown as number);
  };

  advanceBy(ms: number, stepMs = 1000): void {
    const target = this.currentMs + ms;
    while (this.currentMs < target) {
      const nextStep = Math.min(target, this.currentMs + stepMs);
      this.currentMs = nextStep;
      this.flushDue();
    }
  }

  jumpTo(iso: string): void {
    this.currentMs = new Date(iso).getTime();
    this.flushDue();
  }

  private flushDue(): void {
    for (const [id, t] of [...this.timeouts.entries()]) {
      if (t.at <= this.currentMs) {
        this.timeouts.delete(id);
        t.fn();
      }
    }
    for (const [, iv] of [...this.intervals.entries()]) {
      if (iv.nextAt <= this.currentMs) {
        iv.nextAt = this.currentMs + iv.every;
        iv.fn();
      }
    }
  }
}

describe('PrayerScheduler drift-safe scheduling, midnight rollover & resume', () => {
  it('fires pre-adhan and adhan accurately on schedule', () => {
    const clock = new FakeClock('2026-03-15T11:30:00+01:00');
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      adhan: { ...DEFAULT_SETTINGS.adhan, preAdhanMinutes: 10 },
    };

    const events: string[] = [];
    const scheduler = new PrayerScheduler(
      settings,
      DEFAULT_CITY,
      adhkarItems,
      {
        onTick: () => undefined,
        onPreAdhan: (p) => events.push(`pre:${p}`),
        onAdhan: (p) => events.push(`adhan:${p}`),
        onAdhkarReminder: () => undefined,
        onRecompute: () => events.push('recompute'),
      },
      clock,
    );

    scheduler.start();
    const snap = scheduler.getSnapshot();
    const dhuhrMs = new Date(snap.today.times.dhuhr).getTime();
    const deltaToDhuhr = dhuhrMs - clock.now();
    expect(deltaToDhuhr).toBeGreaterThan(0);

    // Advance past Dhuhr
    clock.advanceBy(deltaToDhuhr + 2000, 1000);
    expect(events).toContain('pre:dhuhr');
    expect(events).toContain('adhan:dhuhr');
    scheduler.stop();
  });

  it('recomputes schedule on midnight rollover', () => {
    // 23:59:55 Africa/Algiers
    const clock = new FakeClock('2026-06-10T23:59:55+01:00');
    const recomputedDates: string[] = [];

    const scheduler = new PrayerScheduler(
      DEFAULT_SETTINGS,
      DEFAULT_CITY,
      adhkarItems,
      {
        onTick: () => undefined,
        onPreAdhan: () => undefined,
        onAdhan: () => undefined,
        onAdhkarReminder: () => undefined,
        onRecompute: (today) => recomputedDates.push(today.dateKey),
      },
      clock,
    );

    scheduler.start();
    expect(recomputedDates).toEqual(['2026-06-10']);

    // Advance 10 seconds across midnight into 2026-06-11
    clock.advanceBy(10_000, 1000);
    expect(recomputedDates).toContain('2026-06-11');
    scheduler.stop();
  });

  it('detects sleep/clock jump and recomputes on resume', () => {
    const clock = new FakeClock('2026-06-10T02:00:00+01:00');
    const recomputedDates: string[] = [];

    const scheduler = new PrayerScheduler(
      DEFAULT_SETTINGS,
      DEFAULT_CITY,
      adhkarItems,
      {
        onTick: () => undefined,
        onPreAdhan: () => undefined,
        onAdhan: () => undefined,
        onAdhkarReminder: () => undefined,
        onRecompute: (today) => recomputedDates.push(today.dateKey),
      },
      clock,
    );

    scheduler.start();
    // Simulate PC sleeping past midnight into next day without intermediate ticks
    clock.jumpTo('2026-06-11T10:00:00+01:00');
    scheduler.onSystemResume();

    expect(recomputedDates[recomputedDates.length - 1]).toBe('2026-06-11');
    const snap = scheduler.getSnapshot();
    expect(snap.today.dateKey).toBe('2026-06-11');
    scheduler.stop();
  });
});

import {
  computeCountdownState,
  computeTodayAndTomorrow,
  getActiveCoordinates,
  getAlgiersDateParts,
} from '../src/shared/prayer';
import { getEligiblePeriodicCategories, isWithinQuietHours, pickNextAdhkarItem } from '../src/shared/adhkar';
import type {
  AdhkarItem,
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  ObligatoryPrayerName,
} from '../src/shared/types';

export type ScheduledEvent =
  | { type: 'pre_adhan'; prayer: ObligatoryPrayerName; triggerAtMs: number; prayerTimeIso: string }
  | { type: 'adhan'; prayer: ObligatoryPrayerName; triggerAtMs: number; prayerTimeIso: string }
  | { type: 'post_prayer_adhkar'; prayer: ObligatoryPrayerName; triggerAtMs: number }
  | { type: 'morning_adhkar'; triggerAtMs: number }
  | { type: 'evening_adhkar'; triggerAtMs: number }
  | { type: 'sleep_adhkar'; triggerAtMs: number }
  | { type: 'wakeup_adhkar'; triggerAtMs: number }
  | { type: 'periodic_adhkar'; triggerAtMs: number }
  | { type: 'midnight_rollover'; triggerAtMs: number };

export interface SchedulerHooks {
  onTick: (state: {
    today: ComputedPrayerTimes;
    tomorrow: ComputedPrayerTimes;
    countdown: CountdownState;
  }) => void;
  onPreAdhan: (prayer: ObligatoryPrayerName, minutesRemaining: number, prayerTimeIso: string) => void;
  onAdhan: (prayer: ObligatoryPrayerName, isFriday: boolean, prayerTimeIso: string) => void;
  onAdhkarReminder: (item: AdhkarItem) => void;
  onRecompute: (today: ComputedPrayerTimes, tomorrow: ComputedPrayerTimes) => void;
}

export interface ClockAdapter {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  setInterval: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: ReturnType<typeof setInterval>) => void;
}

const DEFAULT_CLOCK: ClockAdapter = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id),
};

const OBLIGATORY_PRAYERS: ObligatoryPrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function nextAlgiersTimeMs(nowMs: number, hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return nowMs + 86_400_000;
  const parts = getAlgiersDateParts(new Date(nowMs));
  // Africa/Algiers is fixed UTC+1
  const utcHour = h - 1;
  let candidate = Date.UTC(parts.year, parts.month - 1, parts.day, utcHour, m, 0, 0);
  if (candidate <= nowMs) {
    candidate += 86_400_000;
  }
  return candidate;
}

function nextAlgiersMidnightMs(nowMs: number): number {
  const parts = getAlgiersDateParts(new Date(nowMs));
  // 00:00:02 Africa/Algiers = 23:00:02 UTC of same Algiers calendar day? Wait:
  // Next Algiers midnight (day + 1, 00:00:02 UTC+1) = Date.UTC(year, month-1, day + 1, -1, 0, 2)
  return Date.UTC(parts.year, parts.month - 1, parts.day + 1, -1, 0, 2, 0);
}

export class PrayerScheduler {
  private settings: AppSettings;
  private city: City;
  private adhkarItems: AdhkarItem[];
  private hooks: SchedulerHooks;
  private clock: ClockAdapter;

  private today!: ComputedPrayerTimes;
  private tomorrow!: ComputedPrayerTimes;
  private currentDateKey = '';

  private nextEventTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastHeartbeatMs = 0;

  private firedKeys = new Set<string>();
  private adhkarCursor = 0;
  private lastPeriodicAdhkarMs = 0;
  private timeOffsetMs = 0; // Dev time-travel offset

  private isSuppressedByAdhan = false;
  private iqamaTarget: { prayer: ObligatoryPrayerName; endMs: number; totalMs: number } | null = null;

  constructor(
    settings: AppSettings,
    city: City,
    adhkarItems: AdhkarItem[],
    hooks: SchedulerHooks,
    clock: ClockAdapter = DEFAULT_CLOCK,
  ) {
    this.settings = settings;
    this.city = city;
    this.adhkarItems = adhkarItems;
    this.hooks = hooks;
    this.clock = clock;
    this.lastPeriodicAdhkarMs = this.nowMs();
  }

  nowMs(): number {
    return this.clock.now() + this.timeOffsetMs;
  }

  start(): void {
    this.recompute('startup');
    this.lastHeartbeatMs = this.nowMs();
    if (!this.heartbeatTimer) {
      this.heartbeatTimer = this.clock.setInterval(() => this.onHeartbeat(), 1000);
    }
  }

  stop(): void {
    if (this.nextEventTimer) {
      this.clock.clearTimeout(this.nextEventTimer);
      this.nextEventTimer = null;
    }
    if (this.heartbeatTimer) {
      this.clock.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  updateConfig(settings: AppSettings, city: City, adhkarItems?: AdhkarItem[]): void {
    this.settings = settings;
    this.city = city;
    if (adhkarItems) this.adhkarItems = adhkarItems;
    this.recompute('config');
  }

  setAdhanSuppression(suppressed: boolean): void {
    this.isSuppressedByAdhan = suppressed;
    this.emitTick();
  }

  startIqamaCountdown(prayer: ObligatoryPrayerName, minutes: number): void {
    if (minutes <= 0) {
      this.iqamaTarget = null;
      return;
    }
    const totalMs = minutes * 60_000;
    this.iqamaTarget = { prayer, endMs: this.nowMs() + totalMs, totalMs };
    this.emitTick();
  }

  clearIqamaCountdown(): void {
    this.iqamaTarget = null;
    this.emitTick();
  }

  setTimeOffsetMs(offsetMs: number): void {
    this.timeOffsetMs = offsetMs;
    this.firedKeys.clear();
    this.lastPeriodicAdhkarMs = this.nowMs();
    this.recompute('time_travel');
  }

  getSnapshot(): {
    today: ComputedPrayerTimes;
    tomorrow: ComputedPrayerTimes;
    countdown: CountdownState;
  } {
    const now = new Date(this.nowMs());
    const countdown = computeCountdownState(
      now,
      this.today,
      this.tomorrow,
      this.settings,
      this.isSuppressedByAdhan,
      this.iqamaTarget,
    );
    return { today: this.today, tomorrow: this.tomorrow, countdown };
  }

  onSystemResume(): void {
    this.recompute('resume');
  }

  recompute(_reason: string): void {
    const now = new Date(this.nowMs());
    const coords = getActiveCoordinates(this.settings, this.city);
    const { today, tomorrow } = computeTodayAndTomorrow(now, coords, this.settings.calculation);

    if (today.dateKey !== this.currentDateKey) {
      this.currentDateKey = today.dateKey;
      // Prune old fired keys from prior days
      for (const key of this.firedKeys) {
        if (!key.startsWith(today.dateKey)) {
          this.firedKeys.delete(key);
        }
      }
    }

    this.today = today;
    this.tomorrow = tomorrow;
    this.hooks.onRecompute(today, tomorrow);
    this.emitTick();
    this.armNextEventTimer();
  }

  computeNextScheduledEvent(): ScheduledEvent {
    const nowMs = this.nowMs();
    const candidates: ScheduledEvent[] = [];

    const addPrayerCandidates = (dayData: ComputedPrayerTimes) => {
      for (const prayer of OBLIGATORY_PRAYERS) {
        if (!this.settings.adhan.enabledPrayers[prayer]) continue;
        const iso = dayData.times[prayer];
        const prayerMs = new Date(iso).getTime();

        const adhanKey = `${dayData.dateKey}:adhan:${prayer}`;
        if (prayerMs > nowMs && !this.firedKeys.has(adhanKey)) {
          candidates.push({ type: 'adhan', prayer, triggerAtMs: prayerMs, prayerTimeIso: iso });
        }

        const preMin = this.settings.adhan.preAdhanMinutes;
        if (preMin > 0) {
          const preMs = prayerMs - preMin * 60_000;
          const preKey = `${dayData.dateKey}:pre:${prayer}`;
          if (preMs > nowMs && !this.firedKeys.has(preKey)) {
            candidates.push({ type: 'pre_adhan', prayer, triggerAtMs: preMs, prayerTimeIso: iso });
          }
        }

        if (this.settings.adhkar.enabled && this.settings.adhkar.enabledCategories.post_prayer) {
          const postMs = prayerMs + 25 * 60_000;
          const postKey = `${dayData.dateKey}:post:${prayer}`;
          if (postMs > nowMs && !this.firedKeys.has(postKey)) {
            candidates.push({ type: 'post_prayer_adhkar', prayer, triggerAtMs: postMs });
          }
        }
      }
    };

    addPrayerCandidates(this.today);
    addPrayerCandidates(this.tomorrow);

    if (this.settings.adhkar.enabled) {
      if (this.settings.adhkar.enabledCategories.morning) {
        const fajrAfterMs = new Date(this.today.times.fajr).getTime() + 30 * 60_000;
        const key = `${this.today.dateKey}:morning_adhkar`;
        if (fajrAfterMs > nowMs && !this.firedKeys.has(key)) {
          candidates.push({ type: 'morning_adhkar', triggerAtMs: fajrAfterMs });
        }
      }
      if (this.settings.adhkar.enabledCategories.evening) {
        const asrAfterMs = new Date(this.today.times.asr).getTime() + 20 * 60_000;
        const key = `${this.today.dateKey}:evening_adhkar`;
        if (asrAfterMs > nowMs && !this.firedKeys.has(key)) {
          candidates.push({ type: 'evening_adhkar', triggerAtMs: asrAfterMs });
        }
      }
      if (this.settings.adhkar.enabledCategories.sleep) {
        const sleepMs = nextAlgiersTimeMs(nowMs, this.settings.adhkar.sleepTime);
        candidates.push({ type: 'sleep_adhkar', triggerAtMs: sleepMs });
      }
      if (this.settings.adhkar.enabledCategories.wakeup) {
        const wakeupMs = nextAlgiersTimeMs(nowMs, this.settings.adhkar.wakeupTime);
        candidates.push({ type: 'wakeup_adhkar', triggerAtMs: wakeupMs });
      }

      const intervalMs = this.settings.adhkar.intervalMinutes * 60_000;
      const nextPeriodicMs = Math.max(nowMs + 1000, this.lastPeriodicAdhkarMs + intervalMs);
      candidates.push({ type: 'periodic_adhkar', triggerAtMs: nextPeriodicMs });
    }

    candidates.push({
      type: 'midnight_rollover',
      triggerAtMs: nextAlgiersMidnightMs(nowMs),
    });

    candidates.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
    return candidates[0];
  }

  private armNextEventTimer(): void {
    if (this.nextEventTimer) {
      this.clock.clearTimeout(this.nextEventTimer);
      this.nextEventTimer = null;
    }
    const nextEvent = this.computeNextScheduledEvent();
    const delayMs = Math.max(15, Math.min(nextEvent.triggerAtMs - this.nowMs(), 2_147_483_000));
    this.nextEventTimer = this.clock.setTimeout(() => {
      this.processDueEvents();
      this.armNextEventTimer();
    }, delayMs);
  }

  private onHeartbeat(): void {
    const nowMs = this.nowMs();
    const drift = Math.abs(nowMs - (this.lastHeartbeatMs + 1000));
    this.lastHeartbeatMs = nowMs;

    const dateKey = getAlgiersDateParts(new Date(nowMs)).dateKey;
    if (dateKey !== this.currentDateKey) {
      this.recompute('midnight');
      return;
    }

    if (drift > 5000) {
      this.recompute('clock_jump');
      return;
    }

    if (this.iqamaTarget && this.iqamaTarget.endMs <= nowMs) {
      this.iqamaTarget = null;
    }

    this.processDueEvents();
    this.emitTick();
  }

  private emitTick(): void {
    const snap = this.getSnapshot();
    this.hooks.onTick(snap);
  }

  private processDueEvents(): void {
    const nowMs = this.nowMs();

    // 1. Check Adhan & Pre-Adhan (tolerance window: up to 90s late after wake/drift)
    for (const prayer of OBLIGATORY_PRAYERS) {
      if (!this.settings.adhan.enabledPrayers[prayer]) continue;
      const iso = this.today.times[prayer];
      const prayerMs = new Date(iso).getTime();

      const adhanKey = `${this.today.dateKey}:adhan:${prayer}`;
      if (nowMs >= prayerMs && nowMs - prayerMs <= 90_000 && !this.firedKeys.has(adhanKey)) {
        this.firedKeys.add(adhanKey);
        this.hooks.onAdhan(prayer, this.today.hijri.isFriday, iso);
      }

      const preMin = this.settings.adhan.preAdhanMinutes;
      if (preMin > 0) {
        const preMs = prayerMs - preMin * 60_000;
        const preKey = `${this.today.dateKey}:pre:${prayer}`;
        if (nowMs >= preMs && nowMs < prayerMs && nowMs - preMs <= 60_000 && !this.firedKeys.has(preKey)) {
          this.firedKeys.add(preKey);
          this.hooks.onPreAdhan(prayer, preMin, iso);
        }
      }

      if (this.settings.adhkar.enabled && this.settings.adhkar.enabledCategories.post_prayer) {
        const postMs = prayerMs + 25 * 60_000;
        const postKey = `${this.today.dateKey}:post:${prayer}`;
        if (nowMs >= postMs && nowMs - postMs <= 60_000 && !this.firedKeys.has(postKey)) {
          this.firedKeys.add(postKey);
          this.triggerAdhkarFromCategory('post_prayer');
        }
      }
    }

    // 2. Check Morning / Evening / Sleep / Wakeup / Periodic Adhkar
    if (this.settings.adhkar.enabled) {
      const nowDate = new Date(nowMs);
      const quiet = isWithinQuietHours(nowDate, this.settings.adhkar, this.today);

      const fajrAfterMs = new Date(this.today.times.fajr).getTime() + 30 * 60_000;
      const morningKey = `${this.today.dateKey}:morning_adhkar`;
      if (
        this.settings.adhkar.enabledCategories.morning &&
        nowMs >= fajrAfterMs &&
        nowMs - fajrAfterMs <= 60_000 &&
        !this.firedKeys.has(morningKey)
      ) {
        this.firedKeys.add(morningKey);
        if (!quiet) this.triggerAdhkarFromCategory('morning');
      }

      const asrAfterMs = new Date(this.today.times.asr).getTime() + 20 * 60_000;
      const eveningKey = `${this.today.dateKey}:evening_adhkar`;
      if (
        this.settings.adhkar.enabledCategories.evening &&
        nowMs >= asrAfterMs &&
        nowMs - asrAfterMs <= 60_000 &&
        !this.firedKeys.has(eveningKey)
      ) {
        this.firedKeys.add(eveningKey);
        if (!quiet) this.triggerAdhkarFromCategory('evening');
      }

      // Sleep & Wakeup exact minute match in Africa/Algiers
      const hm = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Algiers',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(nowDate);

      if (this.settings.adhkar.enabledCategories.sleep && hm === this.settings.adhkar.sleepTime) {
        const sleepKey = `${this.today.dateKey}:sleep:${hm}`;
        if (!this.firedKeys.has(sleepKey)) {
          this.firedKeys.add(sleepKey);
          this.triggerAdhkarFromCategory('sleep');
        }
      }

      if (this.settings.adhkar.enabledCategories.wakeup && hm === this.settings.adhkar.wakeupTime) {
        const wakeupKey = `${this.today.dateKey}:wakeup:${hm}`;
        if (!this.firedKeys.has(wakeupKey)) {
          this.firedKeys.add(wakeupKey);
          this.triggerAdhkarFromCategory('wakeup');
        }
      }

      const intervalMs = this.settings.adhkar.intervalMinutes * 60_000;
      if (nowMs - this.lastPeriodicAdhkarMs >= intervalMs) {
        this.lastPeriodicAdhkarMs = nowMs;
        if (!quiet) {
          const cats = getEligiblePeriodicCategories(nowDate, this.settings.adhkar, this.today);
          const picked = pickNextAdhkarItem(
            this.adhkarItems,
            cats,
            this.settings.adhkar.order,
            this.adhkarCursor,
          );
          this.adhkarCursor = picked.nextCursor;
          if (picked.item) {
            this.hooks.onAdhkarReminder(picked.item);
          }
        }
      }
    }
  }

  private triggerAdhkarFromCategory(category: AdhkarItem['category']): void {
    const picked = pickNextAdhkarItem(
      this.adhkarItems,
      [category],
      this.settings.adhkar.order,
      this.adhkarCursor,
    );
    this.adhkarCursor = picked.nextCursor;
    if (picked.item) {
      this.hooks.onAdhkarReminder(picked.item);
    }
  }
}

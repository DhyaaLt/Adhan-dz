import {
  getEligiblePeriodicCategories,
  isWithinQuietHours,
  pickNextAdhkarItem,
} from '../src/shared/adhkar';
import {
  computeCountdownState,
  computeTodayAndTomorrow,
  getActiveCoordinates,
  getActiveTimezone,
  getDatePartsInTimezone,
} from '../src/shared/prayer';
import type {
  AdhkarItem,
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  ObligatoryPrayerName,
  PrayerNotificationMode,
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
  | { type: 'snooze_reminder'; prayer: ObligatoryPrayerName; triggerAtMs: number; prayerTimeIso: string }
  | { type: 'midnight_rollover'; triggerAtMs: number };

export interface SchedulerHooks {
  onTick: (state: {
    today: ComputedPrayerTimes;
    tomorrow: ComputedPrayerTimes;
    countdown: CountdownState;
  }) => void;
  onPreAdhan: (prayer: ObligatoryPrayerName, minutesRemaining: number, prayerTimeIso: string) => void;
  onAdhan: (
    prayer: ObligatoryPrayerName,
    isFriday: boolean,
    prayerTimeIso: string,
    mode: PrayerNotificationMode,
  ) => void;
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

const schedulerFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getSchedulerFormatter(locale: string, timezone: string, includeSeconds: boolean): Intl.DateTimeFormat {
  const key = `${locale}|${timezone}|${includeSeconds ? '1' : '0'}`;
  let fmt = schedulerFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      ...(includeSeconds
        ? { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' }),
      hour12: false,
    });
    schedulerFormatterCache.set(key, fmt);
  }
  return fmt;
}

function getZonedNumericParts(ms: number, timezone: string) {
  const parts = getSchedulerFormatter('en-CA', timezone, true).formatToParts(new Date(ms));

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  };
}

function zonedWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const obs1 = getZonedNumericParts(guess, timezone);
  const obs1AsUtc = Date.UTC(obs1.year, obs1.month - 1, obs1.day, obs1.hour, obs1.minute, obs1.second, 0);
  const pass1 = guess - (obs1AsUtc - guess);
  const obs2 = getZonedNumericParts(pass1, timezone);
  const obs2AsUtc = Date.UTC(obs2.year, obs2.month - 1, obs2.day, obs2.hour, obs2.minute, obs2.second, 0);
  return pass1 - (obs2AsUtc - guess);
}

function nextZonedTimeMs(nowMs: number, hhmm: string, timezone: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return nowMs + 86_400_000;
  const parts = getDatePartsInTimezone(new Date(nowMs), timezone);
  let candidate = zonedWallTimeToUtcMs(parts.year, parts.month, parts.day, h, m, 0, timezone);
  if (candidate <= nowMs) {
    const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 12, 0, 0));
    candidate = zonedWallTimeToUtcMs(
      nextDay.getUTCFullYear(),
      nextDay.getUTCMonth() + 1,
      nextDay.getUTCDate(),
      h,
      m,
      0,
      timezone,
    );
  }
  return candidate;
}

function nextZonedMidnightMs(nowMs: number, timezone: string): number {
  const parts = getDatePartsInTimezone(new Date(nowMs), timezone);
  const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 12, 0, 0));
  return zonedWallTimeToUtcMs(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    0,
    0,
    2,
    timezone,
  );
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
  private timeOffsetMs = 0;

  private isSuppressedByAdhan = false;
  private iqamaTarget: { prayer: ObligatoryPrayerName; endMs: number; totalMs: number } | null = null;
  private snoozeTarget: { prayer: ObligatoryPrayerName; triggerAtMs: number; prayerTimeIso: string } | null = null;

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

  private getTimezone(): string {
    return getActiveTimezone(this.settings, this.city);
  }

  private resolvePrayerMode(prayer: ObligatoryPrayerName): PrayerNotificationMode {
    if (this.settings.general.quietMode) return 'silent';
    if (!this.settings.adhan.enabledPrayers[prayer]) return 'silent';
    return this.settings.adhan.prayerModes?.[prayer] ?? 'full';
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

  scheduleSnooze(prayer: ObligatoryPrayerName, minutes: number, prayerTimeIso: string): void {
    const safeMinutes = Math.max(1, Math.min(30, minutes));
    this.snoozeTarget = {
      prayer,
      triggerAtMs: this.nowMs() + safeMinutes * 60_000,
      prayerTimeIso,
    };
    this.armNextEventTimer();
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
    const timezone = this.getTimezone();
    const { today, tomorrow } = computeTodayAndTomorrow(now, coords, this.settings.calculation, timezone);

    if (today.dateKey !== this.currentDateKey) {
      this.currentDateKey = today.dateKey;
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
    const timezone = this.getTimezone();
    const candidates: ScheduledEvent[] = [];

    if (this.snoozeTarget && this.snoozeTarget.triggerAtMs > nowMs) {
      candidates.push({
        type: 'snooze_reminder',
        prayer: this.snoozeTarget.prayer,
        triggerAtMs: this.snoozeTarget.triggerAtMs,
        prayerTimeIso: this.snoozeTarget.prayerTimeIso,
      });
    }

    const addPrayerCandidates = (dayData: ComputedPrayerTimes) => {
      for (const prayer of OBLIGATORY_PRAYERS) {
        const mode = this.resolvePrayerMode(prayer);
        if (mode === 'silent') continue;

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

    if (this.settings.adhkar.enabled && !this.settings.general.quietMode) {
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
        candidates.push({
          type: 'sleep_adhkar',
          triggerAtMs: nextZonedTimeMs(nowMs, this.settings.adhkar.sleepTime, timezone),
        });
      }
      if (this.settings.adhkar.enabledCategories.wakeup) {
        candidates.push({
          type: 'wakeup_adhkar',
          triggerAtMs: nextZonedTimeMs(nowMs, this.settings.adhkar.wakeupTime, timezone),
        });
      }

      const intervalMs = this.settings.adhkar.intervalMinutes * 60_000;
      const nextPeriodicMs = Math.max(nowMs + 1000, this.lastPeriodicAdhkarMs + intervalMs);
      candidates.push({ type: 'periodic_adhkar', triggerAtMs: nextPeriodicMs });
    }

    candidates.push({
      type: 'midnight_rollover',
      triggerAtMs: nextZonedMidnightMs(nowMs, timezone),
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

    const timezone = this.getTimezone();
    const dateKey = getDatePartsInTimezone(new Date(nowMs), timezone).dateKey;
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
    const timezone = this.getTimezone();

    if (this.snoozeTarget && nowMs >= this.snoozeTarget.triggerAtMs) {
      const target = this.snoozeTarget;
      this.snoozeTarget = null;
      const mode = this.resolvePrayerMode(target.prayer);
      if (mode !== 'silent') {
        this.hooks.onAdhan(target.prayer, this.today.hijri.isFriday, target.prayerTimeIso, mode);
      }
    }

    for (const prayer of OBLIGATORY_PRAYERS) {
      const mode = this.resolvePrayerMode(prayer);
      if (mode === 'silent') continue;

      const iso = this.today.times[prayer];
      const prayerMs = new Date(iso).getTime();

      const adhanKey = `${this.today.dateKey}:adhan:${prayer}`;
      if (nowMs >= prayerMs && nowMs - prayerMs <= 90_000 && !this.firedKeys.has(adhanKey)) {
        this.firedKeys.add(adhanKey);
        this.hooks.onAdhan(prayer, this.today.hijri.isFriday, iso, mode);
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

      if (
        this.settings.adhkar.enabled &&
        !this.settings.general.quietMode &&
        this.settings.adhkar.enabledCategories.post_prayer
      ) {
        const postMs = prayerMs + 25 * 60_000;
        const postKey = `${this.today.dateKey}:post:${prayer}`;
        if (nowMs >= postMs && nowMs - postMs <= 60_000 && !this.firedKeys.has(postKey)) {
          this.firedKeys.add(postKey);
          this.triggerAdhkarFromCategory('post_prayer');
        }
      }
    }

    if (this.settings.adhkar.enabled && !this.settings.general.quietMode) {
      const nowDate = new Date(nowMs);
      const quiet = isWithinQuietHours(nowDate, this.settings.adhkar, this.today, timezone);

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

      const hm = getSchedulerFormatter('en-GB', timezone, false).format(nowDate);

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

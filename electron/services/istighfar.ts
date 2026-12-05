import fs from 'node:fs';
import path from 'node:path';
import { createDefaultIstighfarStats } from '../../src/shared/istighfar';
import { getDatePartsInTimezone } from '../../src/shared/prayer';
import type { IstighfarStats } from '../../src/shared/types';

export class IstighfarService {
  private readonly filePath: string;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'istighfar-stats.json');
  }

  getStats(timezone: string): IstighfarStats {
    const todayKey = getDatePartsInTimezone(new Date(), timezone).dateKey;
    if (!fs.existsSync(this.filePath)) {
      return createDefaultIstighfarStats(todayKey);
    }

    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<IstighfarStats>;
      const base = createDefaultIstighfarStats(todayKey);
      const isSameDay = raw.todayDateKey === todayKey;
      return {
        ...base,
        ...raw,
        todayDateKey: todayKey,
        todayTotal: isSameDay ? raw.todayTotal ?? 0 : 0,
        byPhrase: raw.byPhrase ?? {},
        customPhrases: Array.isArray(raw.customPhrases) ? raw.customPhrases : [],
      };
    } catch {
      return createDefaultIstighfarStats(todayKey);
    }
  }

  saveStats(next: IstighfarStats, timezone: string): IstighfarStats {
    const todayKey = getDatePartsInTimezone(new Date(), timezone).dateKey;
    const sanitized: IstighfarStats = {
      ...next,
      todayDateKey: todayKey,
      currentCount: Math.max(0, Math.round(next.currentCount)),
      todayTotal: Math.max(0, Math.round(next.todayTotal)),
      allTimeTotal: Math.max(0, Math.round(next.allTimeTotal)),
      targetCount: Math.max(0, Math.round(next.targetCount)),
    };
    fs.writeFileSync(this.filePath, JSON.stringify(sanitized, null, 2), 'utf8');
    return sanitized;
  }
}

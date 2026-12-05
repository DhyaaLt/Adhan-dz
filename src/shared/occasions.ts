import { computeHijriDate, getDatePartsInTimezone, resolveSafeTimezone } from './prayer';
import type { IslamicOccasion } from './types';

interface OccasionTemplate {
  id: string;
  hijriMonth: number;
  hijriDay: number;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
}

export const ISLAMIC_OCCASION_TEMPLATES: OccasionTemplate[] = [
  {
    id: 'islamic-new-year',
    hijriMonth: 1,
    hijriDay: 1,
    nameAr: 'رأس السنة الهجرية',
    nameEn: 'Islamic New Year',
    subtitleAr: '١ محرم — بداية العام الهجري الجديد',
    subtitleEn: '1 Muharram — Hijri New Year',
  },
  {
    id: 'ashura',
    hijriMonth: 1,
    hijriDay: 10,
    nameAr: 'يوم عاشوراء',
    nameEn: 'Day of Ashura',
    subtitleAr: '١٠ محرم — صيام مستحب يكفر السنة الماضية',
    subtitleEn: '10 Muharram — Recommended Day of Fasting',
  },
  {
    id: 'mawlid',
    hijriMonth: 3,
    hijriDay: 12,
    nameAr: 'ذكرى المولد النبوي الشريف',
    nameEn: 'Al-Mawlid al-Nabawi',
    subtitleAr: '١٢ ربيع الأول — ذكرى مولد خير الأنام ﷺ',
    subtitleEn: '12 Rabi al-Awwal — Birth of Prophet Muhammad ﷺ',
  },
  {
    id: 'isra-miraj',
    hijriMonth: 7,
    hijriDay: 27,
    nameAr: 'ذكرى الإسراء والمعراج',
    nameEn: 'Al-Isra wal-Mi’raj',
    subtitleAr: '٢٧ رجب — معجزة الإسراء والمعراج وفرض الصلوات الخمس',
    subtitleEn: '27 Rajab — The Night Journey & Ascension',
  },
  {
    id: 'mid-shaban',
    hijriMonth: 8,
    hijriDay: 15,
    nameAr: 'ليلة النصف من شعبان',
    nameEn: 'Mid-Sha’ban',
    subtitleAr: '١٥ شعبان — تهيئة القلب لاستقبال رمضان',
    subtitleEn: '15 Sha’ban — Preparation for Ramadan',
  },
  {
    id: 'ramadan-start',
    hijriMonth: 9,
    hijriDay: 1,
    nameAr: 'بداية شهر رمضان المبارك',
    nameEn: 'Start of Ramadan',
    subtitleAr: '١ رمضان — شهر الصيام والقيام والقرآن',
    subtitleEn: '1 Ramadan — First Day of Fasting',
  },
  {
    id: 'laylat-al-qadr',
    hijriMonth: 9,
    hijriDay: 27,
    nameAr: 'ليلة القدر (تحرّي العشر الأواخر)',
    nameEn: 'Laylat al-Qadr (27th Night)',
    subtitleAr: '٢٧ رمضان — خيرٌ من ألف شهر (تُتحرّى في الأوتار)',
    subtitleEn: '27 Ramadan — Seek in the Last Ten Odd Nights',
  },
  {
    id: 'eid-al-fitr',
    hijriMonth: 10,
    hijriDay: 1,
    nameAr: 'عيد الفطر المبارك',
    nameEn: 'Eid al-Fitr',
    subtitleAr: '١ شوال — عيد الفطر وإتمام صيام رمضان',
    subtitleEn: '1 Shawwal — Festival of Breaking the Fast',
  },
  {
    id: 'arafah',
    hijriMonth: 12,
    hijriDay: 9,
    nameAr: 'يوم عرفة',
    nameEn: 'Day of Arafah',
    subtitleAr: '٩ ذو الحجة — أعظم أيام السنة وصيامه يكفر سنتين',
    subtitleEn: '9 Dhu al-Hijjah — Standing at Arafah & Fasting',
  },
  {
    id: 'eid-al-adha',
    hijriMonth: 12,
    hijriDay: 10,
    nameAr: 'عيد الأضحى المبارك',
    nameEn: 'Eid al-Adha',
    subtitleAr: '١٠ ذو الحجة — يوم النحر وعيد الأضحى',
    subtitleEn: '10 Dhu al-Hijjah — Festival of Sacrifice',
  },
];

export function computeUpcomingOccasions(
  now: Date,
  timezone: string,
  hijriAdjustment = 0,
): IslamicOccasion[] {
  const safeTz = resolveSafeTimezone(timezone);
  const startParts = getDatePartsInTimezone(now, safeTz);
  const found = new Map<string, IslamicOccasion>();

  const dateFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Scan up to 370 days ahead in UTC calendar arithmetic starting from local date
  for (let offsetDays = 0; offsetDays <= 370 && found.size < ISLAMIC_OCCASION_TEMPLATES.length; offsetDays++) {
    const candidateUtc = new Date(Date.UTC(startParts.year, startParts.month - 1, startParts.day + offsetDays, 12, 0, 0));
    const gYear = candidateUtc.getUTCFullYear();
    const gMonth = candidateUtc.getUTCMonth() + 1;
    const gDay = candidateUtc.getUTCDate();
    const hijri = computeHijriDate(gYear, gMonth, gDay, hijriAdjustment);

    for (const tpl of ISLAMIC_OCCASION_TEMPLATES) {
      if (found.has(tpl.id)) continue;
      if (hijri.month === tpl.hijriMonth && hijri.day === tpl.hijriDay) {
        const gKey = `${String(gYear).padStart(4, '0')}-${String(gMonth).padStart(2, '0')}-${String(gDay).padStart(2, '0')}`;
        const remainingMs = Math.max(0, offsetDays * 86_400_000);
        const remainingDays = offsetDays;
        const remainingHours = Math.max(0, Math.round(remainingMs / 3_600_000));

        found.set(tpl.id, {
          id: tpl.id,
          nameAr: tpl.nameAr,
          nameEn: tpl.nameEn,
          subtitleAr: tpl.subtitleAr,
          subtitleEn: tpl.subtitleEn,
          hijriDay: hijri.day,
          hijriMonth: hijri.month,
          hijriMonthNameAr: hijri.monthNameAr,
          hijriMonthNameEn: hijri.monthNameEn,
          hijriYear: hijri.year,
          gregorianDateKey: gKey,
          gregorianFormatted: dateFmt.format(candidateUtc),
          remainingDays,
          remainingHours,
          isToday: offsetDays === 0,
        });
      }
    }
  }

  return Array.from(found.values()).sort((a, b) => a.remainingDays - b.remainingDays);
}

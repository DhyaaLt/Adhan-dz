import type { IstighfarPhrase, IstighfarStats } from './types';

export const PRESET_ISTIGHFAR_PHRASES: IstighfarPhrase[] = [
  {
    id: 'sayyid-istighfar',
    textAr: 'أستغفر الله العظيم الذي لا إله إلا هو الحي القيوم وأتوب إليه',
    transliteration: 'Astaghfirullah al-Azim alladhi la ilaha illa Huwa al-Hayyul-Qayyum wa atubu ilayh',
    meaningEn: 'I seek forgiveness from Allah the Almighty, there is no deity except Him, the Ever-Living, the Sustainer, and I repent to Him.',
    defaultTarget: 33,
  },
  {
    id: 'astaghfirullah',
    textAr: 'أستغفر الله',
    transliteration: 'Astaghfirullah',
    meaningEn: 'I seek forgiveness from Allah.',
    defaultTarget: 100,
  },
  {
    id: 'subhanallah-wabihamdih',
    textAr: 'سبحان الله وبحمده',
    transliteration: 'SubhanAllahi wa bihamdih',
    meaningEn: 'Glory be to Allah and praise be to Him (100x daily erases sins).',
    defaultTarget: 100,
  },
  {
    id: 'subhanallah-azim',
    textAr: 'سبحان الله وبحمده، سبحان الله العظيم',
    transliteration: 'SubhanAllahi wa bihamdih, SubhanAllahil-Azim',
    meaningEn: 'Two phrases light on the tongue, heavy on the scale, beloved to Al-Rahman.',
    defaultTarget: 33,
  },
  {
    id: 'tahlil-100',
    textAr: 'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير',
    transliteration: 'La ilaha illAllahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa Huwa ala kulli shay’in Qadir',
    meaningEn: 'There is no deity worthy of worship except Allah alone, with no partner.',
    defaultTarget: 100,
  },
  {
    id: 'salawat',
    textAr: 'اللهم صلّ وسلّم وبارك على نبينا محمد',
    transliteration: 'Allahumma salli wa sallim wa barik ala Nabiyyina Muhammad',
    meaningEn: 'O Allah, send peace and blessings upon our Prophet Muhammad.',
    defaultTarget: 100,
  },
];

export function createDefaultIstighfarStats(todayDateKey: string): IstighfarStats {
  return {
    activePhraseId: PRESET_ISTIGHFAR_PHRASES[0].id,
    targetCount: 100,
    currentCount: 0,
    todayDateKey,
    todayTotal: 0,
    allTimeTotal: 0,
    byPhrase: {},
    customPhrases: [],
    soundOnTarget: true,
  };
}

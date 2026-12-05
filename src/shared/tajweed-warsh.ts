import type { MushafSurahData, TajweedRuleId, TajweedRuleInfo } from './types';

export const TAJWEED_RULES: TajweedRuleInfo[] = [
  {
    id: 'madd',
    nameAr: 'المدود (المتصل والمنفصل واللازم والبدل لورش)',
    nameEn: 'Al-Madd (Elongation · Warsh 6 / Badal)',
    descriptionAr:
      'إطالة الصوت بحرف المد عند الهمز أو السكون (٦ حركات في المتصل والمنفصل واللازم عند ورش، وحركتان/أربع/ست في البدل).',
    descriptionEn: 'Prolongation of vowel letters before hamzah or sukoon (crimson highlight).',
    colorDark: '#FB7185',
    colorLight: '#BE123C',
  },
  {
    id: 'ghunnah',
    nameAr: 'الغنة والإدغام بغنة',
    nameEn: 'Al-Ghunnah & Idgham',
    descriptionAr: 'صوتٌ أغنّ يخرج من الخيشوم بمقدار حركتين عند النون والميم المشددتين والإدغام بغنة.',
    descriptionEn: 'Nasal resonance (2 counts) on doubled Noon/Meem and Idgham with Ghunnah.',
    colorDark: '#34D399',
    colorLight: '#047857',
  },
  {
    id: 'qalqalah',
    nameAr: 'القلقلة (ق ط ب ج د)',
    nameEn: 'Al-Qalqalah (Echoing Bounce)',
    descriptionAr: 'اضطراب المخرج عند النطق بحروف (قطب جد) الساكنة صغرى أو كبرى عند الوقف.',
    descriptionEn: 'Echoing articulation on quiescent Qaf, Ta, Ba, Jeem, Dal.',
    colorDark: '#38BDF8',
    colorLight: '#0369A1',
  },
  {
    id: 'ikhfa',
    nameAr: 'الإخفاء والإقلاب',
    nameEn: 'Al-Ikhfa & Al-Iqlab',
    descriptionAr: 'نطق النون الساكنة أو التنوين بحالة متوسطة بين الإظهار والإدغام، أو قلبها ميماً عند الباء.',
    descriptionEn: 'Concealed Noon Sakinah / Tanween or conversion to Meem before Ba.',
    colorDark: '#FBBF24',
    colorLight: '#B45309',
  },
  {
    id: 'warsh_special',
    nameAr: 'أصول ورش (النقل والتقليل والراء واللام)',
    nameEn: 'Warsh Principles (Naql, Taqleel, Tarqeeq)',
    descriptionAr: 'مواضع النقل والتقليل وترقيق الراء وتغليظ اللام المميزة لرواية الإمام ورش عن نافع.',
    descriptionEn: 'Distinctive Warsh features: vowel transfer, Taqleel, soft Ra, and heavy Lam.',
    colorDark: '#C084FC',
    colorLight: '#6D28D9',
  },
  {
    id: 'silent',
    nameAr: 'همزة الوصل وما لا يُنطق وصلاً',
    nameEn: 'Silent / Elided Letters',
    descriptionAr: 'حروف تُكتب في الرسم ولا تُلفظ حال الوصل كهمزة الوصل وألف التفريق.',
    descriptionEn: 'Orthographic letters omitted during continuous recitation.',
    colorDark: '#71717A',
    colorLight: '#71717A',
  },
];

export interface TajweedSegment {
  text: string;
  rule: TajweedRuleId;
}

const DIACRITIC_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/;
const SHADDAH = '\u0651';
const SUKOON = '\u0652';
const SMALL_SUKOON = '\u06E1';
const TANWEEN_RE = /[\u064B\u064C\u064D]/;
const MADDAH = '\u0653';
const DAGGER_ALIF = '\u0670';
const HAMZAT_WASL = '\u0671';
const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const IKHFA_LETTERS = new Set(['ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك']);
const IDGHAM_GHUNNAH_LETTERS = new Set(['ي', 'ن', 'م', 'و']);
const WARSH_TAQLEEL_LETTERS = new Set(['ى', 'ا', 'ر']);
const HAMZAH_CHARS = new Set(['ء', 'أ', 'إ', 'آ', 'ؤ', 'ئ']);

interface Cluster {
  base: string;
  marks: string;
  raw: string;
}

function splitClusters(text: string): Cluster[] {
  const clusters: Cluster[] = [];
  for (const ch of text) {
    if (DIACRITIC_RE.test(ch) && clusters.length > 0) {
      const prev = clusters[clusters.length - 1];
      prev.marks += ch;
      prev.raw += ch;
    } else {
      clusters.push({ base: ch, marks: '', raw: ch });
    }
  }
  return clusters;
}

/**
 * Lightweight Tajweed rule tokenizer highlighting Warsh & general Tajweed positions
 * cleanly across Arabic Uthmani/Warsh text while keeping full word integrity.
 */
export function tokenizeTajweedText(text: string): TajweedSegment[] {
  const clusters = splitClusters(text);
  const rawSegments: TajweedSegment[] = [];

  for (let i = 0; i < clusters.length; i++) {
    const cur = clusters[i];
    const next = clusters[i + 1];
    const nextNonSpace = cur.base === ' ' ? undefined : clusters[i + 1]?.base === ' ' ? clusters[i + 2] : clusters[i + 1];

    let rule: TajweedRuleId = 'normal';

    if (cur.base === HAMZAT_WASL) {
      rule = 'silent';
    } else if (cur.marks.includes(MADDAH) || cur.marks.includes(DAGGER_ALIF)) {
      rule = 'madd';
    } else if ((cur.base === 'ن' || cur.base === 'م') && cur.marks.includes(SHADDAH)) {
      rule = 'ghunnah';
    } else if (
      QALQALAH_LETTERS.has(cur.base) &&
      (cur.marks.includes(SUKOON) || cur.marks.includes(SMALL_SUKOON))
    ) {
      rule = 'qalqalah';
    } else if (
      ((cur.base === 'ن' && (cur.marks === '' || cur.marks.includes(SUKOON) || cur.marks.includes(SMALL_SUKOON))) ||
        TANWEEN_RE.test(cur.marks)) &&
      nextNonSpace
    ) {
      if (nextNonSpace.base === 'ب' || IKHFA_LETTERS.has(nextNonSpace.base)) {
        rule = 'ikhfa';
      } else if (IDGHAM_GHUNNAH_LETTERS.has(nextNonSpace.base)) {
        rule = 'ghunnah';
      }
    } else if (
      (cur.base === 'ا' || cur.base === 'و' || cur.base === 'ي' || cur.base === 'ى') &&
      (cur.marks === '' || cur.marks.includes(SUKOON) || cur.marks.includes(SMALL_SUKOON)) &&
      next &&
      (HAMZAH_CHARS.has(next.base) || next.marks.includes(SHADDAH))
    ) {
      rule = 'madd';
    } else if (
      cur.base === 'ر' &&
      (cur.marks.includes('\u0650') || cur.marks.includes(SUKOON) || (next && next.base === 'ى'))
    ) {
      rule = 'warsh_special';
    } else if (WARSH_TAQLEEL_LETTERS.has(cur.base) && cur.base === 'ى' && cur.marks.includes(DAGGER_ALIF)) {
      rule = 'warsh_special';
    } else if (cur.base === 'ل' && cur.marks.includes(SHADDAH) && next?.base === 'ه') {
      rule = 'warsh_special';
    }

    const last = rawSegments[rawSegments.length - 1];
    if (last && last.rule === rule) {
      last.text += cur.raw;
    } else {
      rawSegments.push({ text: cur.raw, rule });
    }
  }

  return rawSegments;
}

export const BUILTIN_WARSH_SURAHS: Record<number, MushafSurahData> = {
  1: {
    surahNumber: 1,
    nameAr: 'الفاتحة',
    nameEn: 'Al-Fatihah',
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', juz: 1, page: 1 },
      { numberInSurah: 2, text: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', juz: 1, page: 1 },
      { numberInSurah: 3, text: 'الرَّحْمَٰنِ الرَّحِيمِ', juz: 1, page: 1 },
      { numberInSurah: 4, text: 'مَالِكِ يَوْمِ الدِّينِ', juz: 1, page: 1 },
      { numberInSurah: 5, text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', juz: 1, page: 1 },
      { numberInSurah: 6, text: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ', juz: 1, page: 1 },
      {
        numberInSurah: 7,
        text: 'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ',
        juz: 1,
        page: 1,
      },
    ],
  },
  103: {
    surahNumber: 103,
    nameAr: 'العصر',
    nameEn: "Al-'Asr",
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'وَالْعَصْرِ', juz: 30, page: 601 },
      { numberInSurah: 2, text: 'إِنَّ الْإِنسَانَ لَفِي خُسْرٍ', juz: 30, page: 601 },
      {
        numberInSurah: 3,
        text: 'إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ',
        juz: 30,
        page: 601,
      },
    ],
  },
  108: {
    surahNumber: 108,
    nameAr: 'الكوثر',
    nameEn: 'Al-Kawthar',
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ', juz: 30, page: 602 },
      { numberInSurah: 2, text: 'فَصَلِّ لِرَبِّكَ وَانْحَرْ', juz: 30, page: 602 },
      { numberInSurah: 3, text: 'إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ', juz: 30, page: 602 },
    ],
  },
  112: {
    surahNumber: 112,
    nameAr: 'الإخلاص',
    nameEn: 'Al-Ikhlas',
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'قُلْ هُوَ اللَّهُ أَحَدٌ', juz: 30, page: 604 },
      { numberInSurah: 2, text: 'اللَّهُ الصَّمَدُ', juz: 30, page: 604 },
      { numberInSurah: 3, text: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', juz: 30, page: 604 },
      { numberInSurah: 4, text: 'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ', juz: 30, page: 604 },
    ],
  },
  113: {
    surahNumber: 113,
    nameAr: 'الفلق',
    nameEn: 'Al-Falaq',
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ', juz: 30, page: 604 },
      { numberInSurah: 2, text: 'مِن شَرِّ مَا خَلَقَ', juz: 30, page: 604 },
      { numberInSurah: 3, text: 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ', juz: 30, page: 604 },
      { numberInSurah: 4, text: 'وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ', juz: 30, page: 604 },
      { numberInSurah: 5, text: 'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ', juz: 30, page: 604 },
    ],
  },
  114: {
    surahNumber: 114,
    nameAr: 'الناس',
    nameEn: 'An-Nas',
    narration: 'warsh',
    source: 'builtin-fallback',
    ayahs: [
      { numberInSurah: 1, text: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ', juz: 30, page: 604 },
      { numberInSurah: 2, text: 'مَلِكِ النَّاسِ', juz: 30, page: 604 },
      { numberInSurah: 3, text: 'إِلَٰهِ النَّاسِ', juz: 30, page: 604 },
      { numberInSurah: 4, text: 'مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ', juz: 30, page: 604 },
      { numberInSurah: 5, text: 'الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ', juz: 30, page: 604 },
      { numberInSurah: 6, text: 'مِنَ الْجِنَّةِ وَالنَّاسِ', juz: 30, page: 604 },
    ],
  },
};

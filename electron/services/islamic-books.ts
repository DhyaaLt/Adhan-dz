import fs from 'node:fs';
import path from 'node:path';
import { BUILTIN_BOOK_FALLBACKS, ISLAMIC_BOOKS_CATALOG } from '../../src/shared/books';
import { SURAHS } from '../../src/shared/quran';
import type {
  BooksUserState,
  IslamicBookBookmark,
  IslamicBookContentResponse,
  IslamicBookSectionItem,
} from '../../src/shared/types';

export class IslamicBooksService {
  private readonly cacheDir: string;
  private readonly statePath: string;
  private state: BooksUserState = {
    bookmarks: {},
    lastReadBookId: null,
    fontSize: 20,
  };

  constructor(userDataDir: string) {
    this.cacheDir = path.join(userDataDir, 'books-cache');
    this.statePath = path.join(userDataDir, 'books-state.json');
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.loadState();
  }

  private loadState(): void {
    if (!fs.existsSync(this.statePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.statePath, 'utf8')) as Partial<BooksUserState>;
      this.state = {
        bookmarks: parsed.bookmarks ?? {},
        lastReadBookId: parsed.lastReadBookId ?? null,
        fontSize: typeof parsed.fontSize === 'number' ? parsed.fontSize : 20,
      };
    } catch {
      // ignore
    }
  }

  private saveState(): void {
    fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  getUserState(): BooksUserState {
    return this.state;
  }

  saveBookmark(bookmark: IslamicBookBookmark, fontSize?: number): BooksUserState {
    this.state.bookmarks[bookmark.bookId] = bookmark;
    this.state.lastReadBookId = bookmark.bookId;
    if (typeof fontSize === 'number') {
      this.state.fontSize = Math.max(14, Math.min(34, fontSize));
    }
    this.saveState();
    return this.state;
  }

  setFontSize(fontSize: number): BooksUserState {
    this.state.fontSize = Math.max(14, Math.min(34, fontSize));
    this.saveState();
    return this.state;
  }

  async getSectionContent(bookId: string, sectionId: number): Promise<IslamicBookContentResponse> {
    const book = ISLAMIC_BOOKS_CATALOG.find((b) => b.id === bookId);
    if (!book) {
      throw new Error(`Unknown book: ${bookId}`);
    }

    const safeSection = Math.max(1, Math.min(book.totalSections, Math.round(sectionId)));
    const cacheFile = path.join(this.cacheDir, `${book.id}-sec-${safeSection}.json`);

    if (fs.existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as IslamicBookContentResponse;
        if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
          return { ...cached, source: 'local-cache' };
        }
      } catch {
        // ignore
      }
    }

    try {
      let response: IslamicBookContentResponse | null = null;
      if (book.apiSource === 'hadith-api') {
        response = await this.fetchHadithSection(book.id, book.sourceParam, safeSection);
      } else if (book.apiSource === 'quran-tafseer') {
        response = await this.fetchTafsirSection(book.id, book.sourceParam, safeSection);
      } else if (book.apiSource === 'islamhouse') {
        response = await this.fetchIslamHousePage(book.id, safeSection);
      }

      if (response && response.items.length > 0) {
        fs.writeFileSync(cacheFile, JSON.stringify(response), 'utf8');
        return response;
      }
    } catch {
      // fall back gracefully below
    }

    if (BUILTIN_BOOK_FALLBACKS[book.id]) {
      return BUILTIN_BOOK_FALLBACKS[book.id];
    }

    return {
      bookId: book.id,
      sectionId: safeSection,
      sectionTitleAr: `${book.titleAr} — القسم ${safeSection}`,
      sectionTitleEn: `${book.titleEn} · Section ${safeSection}`,
      source: 'offline-fallback',
      warning: 'Online API currently unreachable. Connect to the internet to load and cache this chapter.',
      items: [
        {
          id: `${book.id}-offline-${safeSection}`,
          numberLabel: 'تنبيه',
          titleAr: 'تعذّر الاتصال بالمكتبة الرقمية',
          textAr: `يرجى التأكد من الاتصال بالإنترنت لتحميل محتوى «${book.titleAr}» وحفظه تلقائياً للقراءة دون اتصال لاحقاً.`,
          reference: book.authorAr,
        },
      ],
    };
  }

  private async fetchHadithSection(
    bookId: string,
    edition: string,
    sectionId: number,
  ): Promise<IslamicBookContentResponse> {
    const editionCache = path.join(this.cacheDir, `edition-${edition}.json`);
    let data: {
      metadata?: { section?: Record<string, string>; sections?: Record<string, string> };
      hadiths?: Array<{ hadithnumber?: number; text?: string; reference?: { book?: number; hadith?: number } }>;
    } | null = null;

    if (fs.existsSync(editionCache)) {
      try {
        data = JSON.parse(fs.readFileSync(editionCache, 'utf8'));
      } catch {
        data = null;
      }
    }

    if (!data) {
      const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${edition}.min.json`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`Hadith API HTTP ${res.status}`);
      data = await res.json();
      fs.writeFileSync(editionCache, JSON.stringify(data), 'utf8');
    }

    const hadiths = (data?.hadiths ?? []).filter((h) => Boolean(h.text && h.text.trim()));
    const sectionsMap = data?.metadata?.sections ?? data?.metadata?.section ?? {};
    const sectionTitleAr = sectionsMap[String(sectionId)] ?? `الباب / الكتاب ${sectionId}`;

    let filtered = hadiths.filter((h) => h.reference?.book === sectionId);
    if (filtered.length === 0) {
      // Slice cleanly by 35 items per section if book numbers aren't aligned
      const startIdx = (sectionId - 1) * 35;
      filtered = hadiths.slice(startIdx, startIdx + 35);
    }

    const items: IslamicBookSectionItem[] = filtered.slice(0, 80).map((h, idx) => ({
      id: `${edition}-${h.hadithnumber ?? idx}`,
      numberLabel: `حديث ${h.hadithnumber ?? idx + 1}`,
      textAr: h.text ?? '',
      reference: sectionTitleAr,
    }));

    return {
      bookId,
      sectionId,
      sectionTitleAr,
      sectionTitleEn: `Book / Chapter ${sectionId}`,
      source: 'online-api',
      items,
    };
  }

  private async fetchTafsirSection(
    bookId: string,
    tafseerId: string,
    surahNumber: number,
  ): Promise<IslamicBookContentResponse> {
    const surahMeta = SURAHS.find((s) => s.number === surahNumber) ?? SURAHS[0];
    const ayahCount = surahMeta.ayahCount;

    const url = `https://api.quran-tafseer.com/tafseer/${tafseerId}/${surahNumber}?ayah_from=1&ayah_to=${ayahCount}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`Tafseer API HTTP ${res.status}`);
    }

    const rows = (await res.json()) as Array<{
      ayah_number?: number;
      text?: string;
      tafseer_name?: string;
    }>;

    const items: IslamicBookSectionItem[] = (Array.isArray(rows) ? rows : []).map((row, idx) => ({
      id: `${bookId}-${surahNumber}-${row.ayah_number ?? idx + 1}`,
      numberLabel: `الآية ${row.ayah_number ?? idx + 1}`,
      textAr: row.text ?? '',
      reference: `سورة ${surahMeta.nameAr} : ${row.ayah_number ?? idx + 1}`,
    }));

    return {
      bookId,
      sectionId: surahNumber,
      sectionTitleAr: `سورة ${surahMeta.nameAr}`,
      sectionTitleEn: `Surah ${surahMeta.nameEn} (${surahNumber}/114)`,
      source: 'online-api',
      items,
    };
  }

  private async fetchIslamHousePage(bookId: string, page: number): Promise<IslamicBookContentResponse> {
    const url = `https://api3.islamhouse.com/v3/paV29H2gm56kvLP/main/books/ar/ar/${page}/20/json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`IslamHouse API HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: Array<{
        id?: number;
        title?: string;
        description?: string;
        full_description?: string;
        prepared_by?: Array<{ title?: string }>;
        attachments?: Array<{ url?: string; extension_type?: string; size?: string }>;
      }>;
    };

    const items: IslamicBookSectionItem[] = (json.data ?? []).map((entry, idx) => {
      const author = entry.prepared_by?.map((p) => p.title).filter(Boolean).join('، ') || 'دار الإسلام';
      const attachmentUrl = entry.attachments?.[0]?.url;
      return {
        id: `ih-${entry.id ?? idx}`,
        numberLabel: `كتاب ${(page - 1) * 20 + idx + 1}`,
        titleAr: entry.title ?? 'كتاب إسلامي',
        textAr: entry.full_description || entry.description || entry.title || '',
        reference: author,
        externalUrl: attachmentUrl,
      };
    });

    return {
      bookId,
      sectionId: page,
      sectionTitleAr: `مكتبة الكتب — الصفحة ${page}`,
      sectionTitleEn: `Islamic Library · Page ${page}`,
      source: 'online-api',
      items,
    };
  }
}

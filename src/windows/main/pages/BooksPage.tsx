import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react';
import { ISLAMIC_BOOKS_CATALOG } from '../../../shared/books';
import { SURAHS } from '../../../shared/quran';
import type {
  BookCategoryId,
  BooksUserState,
  IslamicBookContentResponse,
  IslamicBookMeta,
} from '../../../shared/types';

interface Props {
  isDark: boolean;
}

const CATEGORIES: Array<{ id: BookCategoryId; labelEn: string; labelAr: string }> = [
  { id: 'all', labelEn: 'All Books', labelAr: 'الكل' },
  { id: 'hadith', labelEn: 'Hadith & Sunnah', labelAr: 'الحديث والسنة' },
  { id: 'tafsir', labelEn: 'Quran Tafsir', labelAr: 'كتب التفسير' },
  { id: 'islamic_library', labelEn: 'Islamic Library', labelAr: 'المكتبة الإسلامية' },
];

export const BooksPage: React.FC<Props> = ({ isDark }) => {
  const [category, setCategory] = useState<BookCategoryId>('all');
  const [selectedBook, setSelectedBook] = useState<IslamicBookMeta>(ISLAMIC_BOOKS_CATALOG[0]);
  const [sectionId, setSectionId] = useState<number>(1);
  const [content, setContent] = useState<IslamicBookContentResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchInside, setSearchInside] = useState<string>('');
  const [userState, setUserState] = useState<BooksUserState>({
    bookmarks: {},
    lastReadBookId: null,
    fontSize: 20,
  });

  useEffect(() => {
    window.adhanApi
      .getBooksState()
      .then((st) => {
        setUserState(st);
        if (st.lastReadBookId) {
          const found = ISLAMIC_BOOKS_CATALOG.find((b) => b.id === st.lastReadBookId);
          if (found) {
            setSelectedBook(found);
            const bm = st.bookmarks[found.id];
            if (bm) setSectionId(bm.sectionId);
          }
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.adhanApi
      .getBookSection(selectedBook.id, sectionId)
      .then((res) => {
        if (active) setContent(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBook.id, sectionId]);

  const visibleBooks = useMemo(
    () =>
      category === 'all'
        ? ISLAMIC_BOOKS_CATALOG
        : ISLAMIC_BOOKS_CATALOG.filter((b) => b.category === category),
    [category],
  );

  const filteredItems = useMemo(() => {
    const items = content?.items ?? [];
    const q = searchInside.trim();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.textAr.includes(q) ||
        (it.titleAr && it.titleAr.includes(q)) ||
        (it.reference && it.reference.includes(q)),
    );
  }, [content?.items, searchInside]);

  const selectBook = (book: IslamicBookMeta) => {
    setSelectedBook(book);
    setSearchInside('');
    const saved = userState.bookmarks[book.id];
    setSectionId(saved ? saved.sectionId : 1);
  };

  const handleBookmarkCurrent = async () => {
    const next = await window.adhanApi.saveBookBookmark(
      {
        bookId: selectedBook.id,
        sectionId,
        scrollIndex: 0,
        updatedAt: new Date().toISOString(),
        labelAr: content?.sectionTitleAr ?? `${selectedBook.titleAr} — ${sectionId}`,
      },
      userState.fontSize,
    );
    setUserState(next);
  };

  const handleChangeFontSize = async (delta: number) => {
    const nextSize = Math.max(14, Math.min(34, userState.fontSize + delta));
    setUserState((prev) => ({ ...prev, fontSize: nextSize }));
    const saved = await window.adhanApi.setBooksFontSize(nextSize);
    setUserState(saved);
  };

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-black border-white/15 text-white placeholder:text-zinc-500 focus:border-white/40'
    : 'bg-zinc-50 border-black/15 text-zinc-900 placeholder:text-zinc-400 focus:border-black';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  const currentBookmark = userState.bookmarks[selectedBook.id];
  const isBookmarkedHere = currentBookmark?.sectionId === sectionId;

  return (
    <div className="space-y-5">
      {/* Header & Category Filter */}
      <section className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] opacity-55 font-semibold">
              Hadith, Tafsir & Classical Heritage APIs
            </div>
            <h1 className="font-editorial text-2xl font-bold flex items-center gap-2.5 mt-0.5">
              <BookOpen className="w-5 h-5" />
              <span>Islamic Books Library</span>
              <span dir="rtl" className="font-arabic text-xl opacity-80">
                المكتبة الدينية
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  category === c.id ? primaryBtn : secondaryBtn
                }`}
              >
                {c.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Book Shelf Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {visibleBooks.map((book) => {
            const active = book.id === selectedBook.id;
            const bm = userState.bookmarks[book.id];
            return (
              <button
                key={book.id}
                onClick={() => selectBook(book)}
                className={`text-left rounded-xl border p-3.5 transition space-y-1.5 ${
                  active
                    ? isDark
                      ? 'bg-white text-black border-white shadow'
                      : 'bg-black text-white border-black shadow'
                    : isDark
                      ? 'border-white/10 hover:border-white/25 hover:bg-white/5'
                      : 'border-black/10 hover:border-black/25 hover:bg-black/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-arabic font-bold text-base leading-snug" dir="rtl">
                    {book.titleAr}
                  </div>
                  {bm && <BookMarked className="w-3.5 h-3.5 shrink-0 opacity-75" />}
                </div>
                <div className="text-xs font-semibold opacity-85 truncate">{book.titleEn}</div>
                <div className="text-[11px] opacity-60 truncate">{book.authorAr}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Reader Workspace */}
      <section className={`rounded-3xl border p-5 md:p-6 space-y-4 ${cardSurface}`}>
        {/* Reader Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-current/10">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-arabic font-bold text-xl" dir="rtl">
                {selectedBook.titleAr}
              </h2>
              <span className="text-xs opacity-60">· {selectedBook.authorAr}</span>
              {content && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full border border-current/15 opacity-70">
                  {content.source === 'online-api'
                    ? 'Online API'
                    : content.source === 'local-cache'
                      ? 'Cached Offline'
                      : 'Offline Excerpt'}
                </span>
              )}
            </div>
            <p className="text-xs opacity-65">{selectedBook.descriptionEn}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Chapter / Surah / Page Navigation */}
            <button
              onClick={() => setSectionId((s) => Math.max(1, s - 1))}
              disabled={sectionId <= 1}
              className={`p-2 rounded-xl border disabled:opacity-40 transition ${secondaryBtn}`}
              title="Previous section"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {selectedBook.apiSource === 'quran-tafseer' ? (
              <select
                value={sectionId}
                onChange={(e) => setSectionId(Number(e.target.value))}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold outline-none ${inputSurface}`}
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.nameAr} — {s.nameEn}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={sectionId}
                onChange={(e) => setSectionId(Number(e.target.value))}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold outline-none ${inputSurface}`}
              >
                {Array.from({ length: selectedBook.totalSections }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    Section {n} of {selectedBook.totalSections}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => setSectionId((s) => Math.min(selectedBook.totalSections, s + 1))}
              disabled={sectionId >= selectedBook.totalSections}
              className={`p-2 rounded-xl border disabled:opacity-40 transition ${secondaryBtn}`}
              title="Next section"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Font Size Controls */}
            <div className="flex items-center gap-1 border border-current/15 rounded-xl px-1.5 py-0.5 text-xs">
              <button
                onClick={() => void handleChangeFontSize(-2)}
                className="px-1.5 py-0.5 rounded hover:bg-current/10 font-mono"
                title="Decrease text size"
              >
                A-
              </button>
              <span className="font-mono text-[11px] opacity-65 px-1">{userState.fontSize}px</span>
              <button
                onClick={() => void handleChangeFontSize(2)}
                className="px-1.5 py-0.5 rounded hover:bg-current/10 font-mono"
                title="Increase text size"
              >
                A+
              </button>
            </div>

            {/* Bookmark Button */}
            <button
              onClick={() => void handleBookmarkCurrent()}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                isBookmarkedHere ? primaryBtn : secondaryBtn
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>{isBookmarkedHere ? 'Bookmarked' : 'Bookmark'}</span>
            </button>
          </div>
        </div>

        {/* Search Inside Section */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute top-2.5 left-3 opacity-45" />
            <input
              type="text"
              value={searchInside}
              onChange={(e) => setSearchInside(e.target.value)}
              placeholder="ابحث داخل القسم / Filter text inside this chapter..."
              className={`w-full pl-9 pr-4 py-1.5 rounded-xl border outline-none text-sm ${inputSurface}`}
            />
          </div>
          {content && (
            <div className="font-arabic text-sm font-bold opacity-80" dir="rtl">
              {content.sectionTitleAr}
            </div>
          )}
        </div>

        {content?.warning && (
          <div className="rounded-xl border border-current/15 px-4 py-2.5 text-xs opacity-75">
            {content.warning}
          </div>
        )}

        {/* Content List */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 opacity-65">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs uppercase tracking-widest">Fetching chapter...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm opacity-60">
            No matching passages found in this section.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-current/12 p-4 md:p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full border border-current/15 font-arabic font-bold">
                    {item.numberLabel}
                  </span>
                  {item.reference && (
                    <span className="font-arabic opacity-65" dir="rtl">
                      {item.reference}
                    </span>
                  )}
                </div>

                {item.titleAr && (
                  <h3 className="font-arabic font-bold text-lg" dir="rtl">
                    {item.titleAr}
                  </h3>
                )}

                <p
                  dir="rtl"
                  lang="ar"
                  style={{ fontSize: `${userState.fontSize}px`, lineHeight: 2 }}
                  className="font-sacred text-justify select-text"
                >
                  {item.textAr}
                </p>

                {item.externalUrl && (
                  <div className="pt-1">
                    <button
                      onClick={() => item.externalUrl && void window.adhanApi.openExternal(item.externalUrl)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${secondaryBtn}`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Book / PDF Source</span>
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

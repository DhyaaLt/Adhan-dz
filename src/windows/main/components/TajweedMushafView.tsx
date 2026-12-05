import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Palette,
  Upload,
} from 'lucide-react';
import { SURAHS } from '../../../shared/quran';
import { TAJWEED_RULES, tokenizeTajweedText } from '../../../shared/tajweed-warsh';
import type {
  MushafPdfExportRequest,
  MushafPdfExportResult,
  MushafSourceInfo,
  MushafSurahData,
  TajweedRuleId,
} from '../../../shared/types';

interface Props {
  isDark: boolean;
  initialSurah?: number;
}

const FONT_SIZES = [22, 26, 30, 36];

export const TajweedMushafView: React.FC<Props> = ({ isDark, initialSurah = 1 }) => {
  const [surahNumber, setSurahNumber] = useState(initialSurah);
  const [surahData, setSurahData] = useState<MushafSurahData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tajweedColored, setTajweedColored] = useState(true);
  const [showLegend, setShowLegend] = useState(true);
  const [fontIdx, setFontIdx] = useState(1);

  const [sourceInfo, setSourceInfo] = useState<MushafSourceInfo | null>(null);
  const [viewMode, setViewMode] = useState<'interactive' | 'local-pdf'>('interactive');

  const [exportScope, setExportScope] = useState<MushafPdfExportRequest['scope']>('surah');
  const [rangeStart, setRangeStart] = useState(78);
  const [rangeEnd, setRangeEnd] = useState(114);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ statusText: string; percent: number } | null>(
    null,
  );
  const [exportResult, setExportResult] = useState<MushafPdfExportResult | null>(null);

  useEffect(() => {
    window.adhanApi
      .getMushafSourceInfo()
      .then(setSourceInfo)
      .catch(() => undefined);

    const unsub = window.adhanApi.onMushafPdfProgress((ev) => {
      setExportProgress(ev);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    window.adhanApi
      .getMushafSurah(surahNumber)
      .then((res) => {
        if (active) setSurahData(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surahNumber]);

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-black border-white/15 text-white focus:border-white/40'
    : 'bg-zinc-50 border-black/15 text-zinc-900 focus:border-black';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  const ruleColor = (rule: TajweedRuleId): string | undefined => {
    if (!tajweedColored || rule === 'normal') return undefined;
    const found = TAJWEED_RULES.find((r) => r.id === rule);
    return isDark ? found?.colorDark : found?.colorLight;
  };

  const handleImportPdf = async () => {
    const info = await window.adhanApi.importMushafPdf();
    setSourceInfo(info);
    if (info.activePdfMediaUrl) {
      setViewMode('local-pdf');
    }
  };

  const handleExportPdf = async () => {
    setExportBusy(true);
    setExportResult(null);
    setExportProgress({ statusText: 'Preparing export...', percent: 10 });
    try {
      const res = await window.adhanApi.exportMushafPdf({
        scope: exportScope,
        surahNumber,
        startPage: rangeStart,
        endPage: rangeEnd,
      });
      setExportResult(res);
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <section className={`rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] uppercase tracking-[0.18em] opacity-55 font-semibold">
              Riwayat Warsh &apos;an Nafi&apos; · Color-Coded Tajweed
            </div>
            <h2 className="font-editorial text-2xl font-bold flex flex-wrap items-center gap-2.5">
              <span>Tajweed Mushaf (Warsh)</span>
              <span dir="rtl" className="font-sacred text-xl opacity-85">
                مصحف التجويد — برواية ورش عن نافع
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setViewMode('interactive')}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                viewMode === 'interactive' ? primaryBtn : secondaryBtn
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Interactive Warsh Reader</span>
            </button>

            {sourceInfo?.activePdfMediaUrl && (
              <button
                onClick={() => setViewMode('local-pdf')}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                  viewMode === 'local-pdf' ? primaryBtn : secondaryBtn
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Linked PDF Viewer</span>
              </button>
            )}

            <button
              onClick={() => void handleImportPdf()}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
              title="Link your local مصحف التجويد الملون.pdf file"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{sourceInfo?.activePdfFileName ? 'Replace Local PDF' : 'Import Local PDF'}</span>
            </button>
          </div>
        </div>

        {/* Navigation & Typography Controls */}
        {viewMode === 'interactive' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-current/10">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSurahNumber((n) => (n <= 1 ? 114 : n - 1))}
                className={`p-2 rounded-xl border transition ${secondaryBtn}`}
                title="Previous Surah"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={surahNumber}
                onChange={(e) => setSurahNumber(Number(e.target.value))}
                className={`px-3 py-1.5 rounded-xl border text-sm font-medium outline-none ${inputSurface}`}
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.nameEn} — {s.nameAr}
                  </option>
                ))}
              </select>

              <button
                onClick={() => setSurahNumber((n) => (n >= 114 ? 1 : n + 1))}
                className={`p-2 rounded-xl border transition ${secondaryBtn}`}
                title="Next Surah"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {surahData && (
                <span className="text-[11px] px-2.5 py-1 rounded-full border border-current/15 opacity-70">
                  {surahData.source === 'local-cache'
                    ? 'Cached Offline'
                    : surahData.source === 'online-api'
                      ? 'Warsh Text Loaded'
                      : 'Built-in Offline'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setTajweedColored((v) => !v)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                  tajweedColored ? primaryBtn : secondaryBtn
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>{tajweedColored ? 'Tajweed Colors On' : 'Monochrome Ink'}</span>
              </button>

              <button
                onClick={() => setShowLegend((v) => !v)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${secondaryBtn}`}
              >
                {showLegend ? 'Hide Tajweed Key' : 'Show Tajweed Key'}
              </button>

              <div className="flex items-center gap-1 border border-current/15 rounded-xl p-0.5">
                {(['S', 'M', 'L', 'XL'] as const).map((lbl, idx) => (
                  <button
                    key={lbl}
                    onClick={() => setFontIdx(idx)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono transition ${
                      fontIdx === idx ? primaryBtn : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tajweed Key / Legend (مفتاح أحكام التجويد) */}
        {viewMode === 'interactive' && showLegend && (
          <div className="rounded-xl border border-current/12 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Tajweed Color Key (Warsh &apos;an Nafi&apos;)</span>
              <span dir="rtl" className="font-arabic text-sm">
                مفتاح أحكام التجويد برواية ورش
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {TAJWEED_RULES.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-lg border border-current/10 p-2.5 flex items-start gap-2.5"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full mt-0.5 shrink-0 border border-current/20"
                    style={{ backgroundColor: isDark ? rule.colorDark : rule.colorLight }}
                  />
                  <div className="min-w-0">
                    <div className="font-arabic font-bold text-xs" dir="rtl">
                      {rule.nameAr}
                    </div>
                    <div className="text-[11px] opacity-65 mt-0.5">{rule.nameEn}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* PDF Export Bar (تحميل PDF) */}
      <section className={`rounded-2xl border p-5 space-y-3 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Download className="w-4 h-4" />
              <span>Export / Download Tajweed Mushaf PDF</span>
              <span dir="rtl" className="font-arabic opacity-70">
                تحميل مصحف التجويد (PDF)
              </span>
            </h3>
            <p className="text-xs opacity-65 mt-0.5">
              Save as <span className="font-mono">Yusr-Mushaf-Tajweed-Warsh.pdf</span> for full Mushaf, current Surah, or Surah range.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as MushafPdfExportRequest['scope'])}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold outline-none ${inputSurface}`}
            >
              <option value="surah">Current Surah ({surahNumber})</option>
              <option value="page-range">Surah Range (Custom)</option>
              <option value="full-mushaf">
                Full Mushaf {sourceInfo?.activePdfFileName ? '(Linked PDF)' : '(114 Surahs)'}
              </option>
            </select>

            {exportScope === 'page-range' && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="number"
                  min={1}
                  max={114}
                  value={rangeStart}
                  onChange={(e) => setRangeStart(Math.max(1, Math.min(114, Number(e.target.value) || 1)))}
                  className={`w-16 px-2 py-1.5 rounded-xl border font-mono ${inputSurface}`}
                  title="Start Surah"
                />
                <span className="opacity-50">to</span>
                <input
                  type="number"
                  min={rangeStart}
                  max={114}
                  value={rangeEnd}
                  onChange={(e) =>
                    setRangeEnd(Math.max(rangeStart, Math.min(114, Number(e.target.value) || 114)))
                  }
                  className={`w-16 px-2 py-1.5 rounded-xl border font-mono ${inputSurface}`}
                  title="End Surah"
                />
              </div>
            )}

            <button
              onClick={() => void handleExportPdf()}
              disabled={exportBusy}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 ${primaryBtn}`}
            >
              {exportBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exportBusy ? 'Generating PDF...' : 'Download PDF (تحميل PDF)'}</span>
            </button>
          </div>
        </div>

        {exportBusy && exportProgress && (
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between opacity-75">
              <span>{exportProgress.statusText}</span>
              <span className="font-mono">{exportProgress.percent}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-current/10 overflow-hidden">
              <div
                className="h-full bg-current transition-all duration-300"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {exportResult && !exportResult.canceled && (
          <div className="rounded-xl border border-current/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            {exportResult.ok ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Saved successfully: <span className="font-mono">{exportResult.savedPath}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => exportResult.savedPath && void window.adhanApi.openPath(exportResult.savedPath)}
                    className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1 ${primaryBtn}`}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open PDF</span>
                  </button>
                  <button
                    onClick={() =>
                      exportResult.savedPath && void window.adhanApi.showItemInFolder(exportResult.savedPath)
                    }
                    className={`px-3 py-1 rounded-lg border font-semibold flex items-center gap-1 ${secondaryBtn}`}
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Show Folder</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="text-red-500 font-medium">
                PDF Export Error: {exportResult.error ?? 'Unknown error'}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Mushaf Reading Surface */}
      {viewMode === 'local-pdf' && sourceInfo?.activePdfMediaUrl ? (
        <section className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
          <div className="px-4 py-2.5 border-b border-current/10 flex items-center justify-between text-xs">
            <span className="font-semibold">
              Local PDF: {sourceInfo.activePdfFileName} ({(sourceInfo.activePdfSizeBytes / (1024 * 1024)).toFixed(1)} MB)
            </span>
            <button
              onClick={() => setViewMode('interactive')}
              className={`px-2.5 py-1 rounded-lg border ${secondaryBtn}`}
            >
              Switch to Interactive Warsh Text
            </button>
          </div>
          <iframe
            src={sourceInfo.activePdfMediaUrl}
            title="Tajweed Warsh Mushaf PDF"
            className="w-full h-[72vh] bg-white"
          />
        </section>
      ) : (
        <section className={`rounded-3xl border p-6 md:p-8 shadow-lg ${cardSurface}`}>
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 opacity-65">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs uppercase tracking-widest">Loading Warsh Mushaf...</span>
            </div>
          ) : surahData ? (
            <div className="space-y-6">
              <div className="pb-4 border-b border-current/15 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-editorial text-2xl font-bold">
                    {surahData.surahNumber}. {surahData.nameEn}
                  </h3>
                  <div className="text-xs opacity-60">Riwayat Warsh &apos;an Nafi&apos; · Color-Coded Tajweed</div>
                </div>
                <div className="font-sacred text-3xl font-bold" dir="rtl">
                  سُورَةُ {surahData.nameAr}
                </div>
              </div>

              {surahData.surahNumber !== 1 && surahData.surahNumber !== 9 && (
                <div className="text-center font-sacred text-2xl py-2 opacity-90" dir="rtl">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </div>
              )}

              <div
                dir="rtl"
                lang="ar"
                style={{ fontSize: `${FONT_SIZES[fontIdx]}px`, lineHeight: 2.25 }}
                className="font-sacred text-justify select-text"
              >
                {surahData.ayahs.map((ayah) => (
                  <React.Fragment key={ayah.numberInSurah}>
                    <span>
                      {tokenizeTajweedText(ayah.text).map((seg, idx) => (
                        <span key={idx} style={{ color: ruleColor(seg.rule) }}>
                          {seg.text}
                        </span>
                      ))}
                    </span>{' '}
                    <span className="inline-block text-[0.72em] opacity-65 px-1 font-arabic">
                      ﴿{ayah.numberInSurah}﴾
                    </span>{' '}
                  </React.Fragment>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
};

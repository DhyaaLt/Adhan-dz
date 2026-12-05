import { BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { SURAHS } from '../../src/shared/quran';
import { BUILTIN_WARSH_SURAHS, TAJWEED_RULES, tokenizeTajweedText } from '../../src/shared/tajweed-warsh';
import type {
  MushafAyah,
  MushafPdfExportRequest,
  MushafSourceInfo,
  MushafSurahData,
  TajweedRuleId,
} from '../../src/shared/types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const RULE_COLOR_PRINT: Record<TajweedRuleId, string> = {
  normal: '#111827',
  madd: '#BE123C',
  ghunnah: '#047857',
  qalqalah: '#0369A1',
  ikhfa: '#B45309',
  warsh_special: '#6D28D9',
  silent: '#71717A',
};

export class MushafWarshService {
  private readonly cacheDir: string;
  private readonly importedPdfDir: string;

  constructor(
    userDataDir: string,
    private readonly bundledMushafDir: string,
  ) {
    this.cacheDir = path.join(userDataDir, 'mushaf-cache');
    this.importedPdfDir = path.join(userDataDir, 'mushaf');
    fs.mkdirSync(this.cacheDir, { recursive: true });
    fs.mkdirSync(this.importedPdfDir, { recursive: true });
  }

  private getBundledPdfPath(): string | null {
    if (!fs.existsSync(this.bundledMushafDir)) return null;
    const files = fs.readdirSync(this.bundledMushafDir).filter((f) => f.toLowerCase().endsWith('.pdf'));
    if (files.length === 0) return null;
    return path.join(this.bundledMushafDir, files[0]);
  }

  private getImportedPdfPath(): string | null {
    if (!fs.existsSync(this.importedPdfDir)) return null;
    const files = fs.readdirSync(this.importedPdfDir).filter((f) => f.toLowerCase().endsWith('.pdf'));
    if (files.length === 0) return null;
    return path.join(this.importedPdfDir, files[0]);
  }

  getSourceInfo(): MushafSourceInfo {
    const bundled = this.getBundledPdfPath();
    const imported = this.getImportedPdfPath();
    const active = imported ?? bundled;
    const sizeBytes = active && fs.existsSync(active) ? fs.statSync(active).size : 0;
    const scope = imported ? 'imported' : 'bundled';

    return {
      hasBundledPdf: Boolean(bundled),
      hasImportedPdf: Boolean(imported),
      activePdfFileName: active ? path.basename(active) : null,
      activePdfSizeBytes: sizeBytes,
      activePdfMediaUrl: active ? `adhan-media://mushaf-${scope}/${encodeURIComponent(path.basename(active))}` : null,
    };
  }

  resolvePdfFile(scope: string, rawFileName: string): string | null {
    const safeName = path.basename(decodeURIComponent(rawFileName));
    const baseDir = scope === 'mushaf-imported' ? this.importedPdfDir : this.bundledMushafDir;
    const resolved = path.join(baseDir, safeName);
    if (!resolved.startsWith(baseDir) || !fs.existsSync(resolved)) {
      return null;
    }
    return resolved;
  }

  importLocalPdf(sourcePath: string): MushafSourceInfo {
    if (!sourcePath.toLowerCase().endsWith('.pdf') || !fs.existsSync(sourcePath)) {
      throw new Error('Selected file is not a valid PDF');
    }
    // Remove previous imported PDFs so one canonical local Mushaf is active
    for (const existing of fs.readdirSync(this.importedPdfDir)) {
      if (existing.toLowerCase().endsWith('.pdf')) {
        try {
          fs.unlinkSync(path.join(this.importedPdfDir, existing));
        } catch {
          // ignore
        }
      }
    }
    const destName = 'mushaf-tajweed-warsh.pdf';
    fs.copyFileSync(sourcePath, path.join(this.importedPdfDir, destName));
    return this.getSourceInfo();
  }

  async getSurah(surahNumber: number): Promise<MushafSurahData> {
    const safeNum = Math.max(1, Math.min(114, Math.round(surahNumber)));
    const meta = SURAHS.find((s) => s.number === safeNum) ?? SURAHS[0];
    const cacheFile = path.join(this.cacheDir, `warsh-${safeNum}.json`);

    if (fs.existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as MushafSurahData;
        if (cached && Array.isArray(cached.ayahs) && cached.ayahs.length > 0) {
          return { ...cached, source: 'local-cache' };
        }
      } catch {
        // ignore corrupted cache
      }
    }

    // Primary Warsh 'an Nafi' endpoint (King Fahd Complex Warsh edition via fawazahmed0/quran-api)
    try {
      const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/ara-quranwarsh/${safeNum}.min.json`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const json = (await res.json()) as {
          chapter?: Array<{ verse?: number; text?: string }>;
        };
        if (Array.isArray(json.chapter) && json.chapter.length > 0) {
          const ayahs: MushafAyah[] = json.chapter.map((v, idx) => ({
            numberInSurah: v.verse ?? idx + 1,
            text: v.text ?? '',
          }));
          const payload: MushafSurahData = {
            surahNumber: safeNum,
            nameAr: meta.nameAr,
            nameEn: meta.nameEn,
            narration: 'warsh',
            source: 'online-api',
            ayahs,
          };
          fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf8');
          return payload;
        }
      }
    } catch {
      // fall through to secondary endpoint
    }

    // Secondary Uthmani fallback endpoint
    try {
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${safeNum}/quran-uthmani`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: { ayahs?: Array<{ numberInSurah?: number; text?: string; juz?: number; page?: number }> };
        };
        const rawAyahs = json.data?.ayahs ?? [];
        if (rawAyahs.length > 0) {
          const ayahs: MushafAyah[] = rawAyahs.map((a, idx) => ({
            numberInSurah: a.numberInSurah ?? idx + 1,
            text: a.text ?? '',
            juz: a.juz,
            page: a.page,
          }));
          const payload: MushafSurahData = {
            surahNumber: safeNum,
            nameAr: meta.nameAr,
            nameEn: meta.nameEn,
            narration: 'warsh',
            source: 'online-api',
            ayahs,
          };
          fs.writeFileSync(cacheFile, JSON.stringify(payload), 'utf8');
          return payload;
        }
      }
    } catch {
      // fall through to built-in offline fallback
    }

    if (BUILTIN_WARSH_SURAHS[safeNum]) {
      return BUILTIN_WARSH_SURAHS[safeNum];
    }

    return {
      surahNumber: safeNum,
      nameAr: meta.nameAr,
      nameEn: meta.nameEn,
      narration: 'warsh',
      source: 'builtin-fallback',
      ayahs: [
        {
          numberInSurah: 1,
          text: `سورة ${meta.nameAr} — يرجى الاتصال بالإنترنت لمرة واحدة لتنزيل نص السورة برواية ورش وحفظه محلياً، أو استيراد ملف مصحف التجويد الملون (PDF).`,
        },
      ],
    };
  }

  async exportToPdf(
    req: MushafPdfExportRequest,
    destPath: string,
    onProgress: (statusText: string, percent: number) => void,
  ): Promise<{ modeUsed: 'copied-local-pdf' | 'generated-warsh-pdf'; sizeBytes: number }> {
    const activePdf = this.getImportedPdfPath() ?? this.getBundledPdfPath();

    // If user requests full Mushaf and a local Warsh Tajweed PDF is linked/bundled, copy it directly
    if (req.scope === 'full-mushaf' && activePdf && fs.existsSync(activePdf)) {
      onProgress('Copying Warsh Tajweed Mushaf PDF...', 25);
      await fs.promises.copyFile(activePdf, destPath);
      const stat = fs.statSync(destPath);
      onProgress('Saved successfully', 100);
      return { modeUsed: 'copied-local-pdf', sizeBytes: stat.size };
    }

    onProgress('Preparing Warsh Tajweed pages...', 18);

    const surahsToInclude: MushafSurahData[] = [];
    if (req.scope === 'surah') {
      const target = Math.max(1, Math.min(114, req.surahNumber ?? 1));
      surahsToInclude.push(await this.getSurah(target));
    } else if (req.scope === 'page-range') {
      // Map Juz/Range cleanly across selected Surah numbers (1..114)
      const start = Math.max(1, Math.min(114, req.startPage ?? 1));
      const end = Math.max(start, Math.min(114, req.endPage ?? Math.min(114, start + 4)));
      const total = end - start + 1;
      for (let i = start; i <= end; i++) {
        surahsToInclude.push(await this.getSurah(i));
        onProgress(
          `Loading Surah ${i} of ${end}...`,
          18 + Math.round(((i - start + 1) / total) * 42),
        );
      }
    } else {
      // Full digital Mushaf export fallback (downloads/reads cached Surahs in batches)
      for (let i = 1; i <= 114; i++) {
        surahsToInclude.push(await this.getSurah(i));
        if (i % 6 === 0 || i === 114) {
          onProgress(`Preparing Surah ${i} / 114...`, 18 + Math.round((i / 114) * 52));
        }
      }
    }

    onProgress('Generating Tajweed PDF document...', 78);

    const html = this.buildPrintableHtml(surahsToInclude);
    const printWin = new BrowserWindow({
      show: false,
      width: 900,
      height: 1200,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    try {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const pdfBuffer = await printWin.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        margins: { top: 0.45, bottom: 0.45, left: 0.45, right: 0.45 },
      });
      await fs.promises.writeFile(destPath, pdfBuffer);
      onProgress('Saved successfully', 100);
      return { modeUsed: 'generated-warsh-pdf', sizeBytes: pdfBuffer.length };
    } finally {
      if (!printWin.isDestroyed()) {
        printWin.destroy();
      }
    }
  }

  private buildPrintableHtml(surahs: MushafSurahData[]): string {
    const legendHtml = TAJWEED_RULES.map(
      (rule) =>
        `<div class="legend-item"><span class="dot" style="background:${rule.colorLight}"></span><div><strong>${escapeHtml(rule.nameAr)}</strong><div class="legend-desc">${escapeHtml(rule.descriptionAr)}</div></div></div>`,
    ).join('');

    const surahBlocks = surahs
      .map((s) => {
        const ayahsHtml = s.ayahs
          .map((a) => {
            const segments = tokenizeTajweedText(a.text)
              .map(
                (seg) =>
                  `<span style="color:${RULE_COLOR_PRINT[seg.rule]}">${escapeHtml(seg.text)}</span>`,
              )
              .join('');
            return `${segments} <span class="ayah-num">﴿${a.numberInSurah}﴾</span> `;
          })
          .join(' ');

        const basmalah =
          s.surahNumber !== 1 && s.surahNumber !== 9
            ? '<div class="basmalah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>'
            : '';

        return `
          <section class="surah">
            <div class="surah-header">
              <span>سُورَةُ ${escapeHtml(s.nameAr)}</span>
              <span class="meta">${escapeHtml(s.nameEn)} · رواية ورش عن نافع</span>
            </div>
            ${basmalah}
            <div class="ayah-flow">${ayahsHtml}</div>
          </section>
        `;
      })
      .join('\n');

    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: "Amiri", "Noto Naskh Arabic", "Traditional Arabic", serif; color: #111; background: #fff; margin: 0; padding: 18px; }
  .cover { border: 2px solid #111; border-radius: 12px; padding: 18px 20px; margin-bottom: 20px; }
  .cover h1 { margin: 0 0 6px 0; font-size: 24px; }
  .cover p { margin: 0; font-size: 13px; color: #444; }
  .legend { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #ddd; }
  .legend-item { display: flex; align-items: flex-start; gap: 8px; font-size: 11px; }
  .dot { width: 10px; height: 10px; border-radius: 99px; margin-top: 4px; flex-shrink: 0; }
  .legend-desc { color: #555; font-size: 10px; }
  .surah { page-break-inside: avoid; margin-bottom: 24px; border: 1px solid #d4d4d8; border-radius: 10px; padding: 14px 18px; }
  .surah-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #111; padding-bottom: 6px; margin-bottom: 10px; font-size: 18px; font-weight: bold; }
  .meta { font-size: 12px; color: #555; font-weight: normal; }
  .basmalah { text-align: center; font-size: 18px; margin: 8px 0 12px; color: #111; }
  .ayah-flow { font-size: 20px; line-height: 2.15; text-align: justify; }
  .ayah-num { font-size: 15px; color: #444; padding: 0 3px; }
</style>
</head>
<body>
  <div class="cover">
    <h1>مصحف التجويد — برواية الإمام ورش عن نافع</h1>
    <p>تطبيق يُسْر (Yusr) · إصدار الطباعة الملوّن لأحكام التجويد</p>
    <div class="legend">${legendHtml}</div>
  </div>
  ${surahBlocks}
</body>
</html>`;
  }
}

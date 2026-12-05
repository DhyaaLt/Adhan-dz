import fs from 'node:fs';
import path from 'node:path';
import { buildSurahAudioUrl, QURAN_RECITERS } from '../../src/shared/quran';
import type {
  QuranDownloadEntry,
  QuranDownloadProgress,
  QuranDownloadsSnapshot,
} from '../../src/shared/types';

export class QuranDownloadService {
  private readonly audioRootDir: string;
  private readonly manifestPath: string;
  private entries: Record<string, QuranDownloadEntry> = {};
  private readonly activeControllers = new Map<string, AbortController>();

  constructor(
    userDataDir: string,
    private readonly onProgress: (event: QuranDownloadProgress) => void,
  ) {
    this.audioRootDir = path.join(userDataDir, 'quran-audio');
    this.manifestPath = path.join(userDataDir, 'quran-downloads.json');
    fs.mkdirSync(this.audioRootDir, { recursive: true });
    this.loadManifest();
  }

  static makeKey(reciterId: string, surahNumber: number): string {
    return `${reciterId}:${surahNumber}`;
  }

  private loadManifest(): void {
    if (!fs.existsSync(this.manifestPath)) {
      this.entries = {};
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.manifestPath, 'utf8')) as Record<
        string,
        QuranDownloadEntry
      >;
      const valid: Record<string, QuranDownloadEntry> = {};
      for (const [k, entry] of Object.entries(parsed)) {
        if (entry && entry.filePath && fs.existsSync(entry.filePath)) {
          valid[k] = entry;
        }
      }
      this.entries = valid;
    } catch {
      this.entries = {};
    }
  }

  private saveManifest(): void {
    fs.writeFileSync(this.manifestPath, JSON.stringify(this.entries, null, 2), 'utf8');
  }

  getSnapshot(): QuranDownloadsSnapshot {
    const entries = Object.values(this.entries).filter((e) => fs.existsSync(e.filePath));
    const totalBytes = entries.reduce((sum, e) => sum + (e.sizeBytes || 0), 0);
    return { entries, totalBytes };
  }

  resolveLocalAudioFile(reciterId: string, rawFileName: string): string | null {
    const safeReciter = path.basename(reciterId);
    const safeFile = path.basename(decodeURIComponent(rawFileName));
    const reciterDir = path.join(this.audioRootDir, safeReciter);
    const resolved = path.join(reciterDir, safeFile);
    if (!resolved.startsWith(reciterDir) || !fs.existsSync(resolved)) {
      return null;
    }
    return resolved;
  }

  async downloadSurah(reciterId: string, surahNumber: number): Promise<QuranDownloadEntry | null> {
    const reciter = QURAN_RECITERS.find((r) => r.id === reciterId);
    if (!reciter || surahNumber < 1 || surahNumber > 114) {
      throw new Error('Invalid reciter or surah number');
    }

    const key = QuranDownloadService.makeKey(reciter.id, surahNumber);
    const existing = this.entries[key];
    if (existing && fs.existsSync(existing.filePath)) {
      this.onProgress({
        key,
        reciterId: reciter.id,
        surahNumber,
        status: 'downloaded',
        progress: 100,
        sizeBytes: existing.sizeBytes,
      });
      return existing;
    }

    if (this.activeControllers.has(key)) {
      return null;
    }

    const padded = String(surahNumber).padStart(3, '0');
    const fileName = `${padded}.mp3`;
    const reciterDir = path.join(this.audioRootDir, reciter.id);
    fs.mkdirSync(reciterDir, { recursive: true });
    const finalPath = path.join(reciterDir, fileName);
    const tempPath = `${finalPath}.part`;

    const controller = new AbortController();
    this.activeControllers.set(key, controller);

    this.onProgress({
      key,
      reciterId: reciter.id,
      surahNumber,
      status: 'downloading',
      progress: 0,
    });

    try {
      const url = buildSurahAudioUrl(reciter, surahNumber);
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} downloading recitation`);
      }

      const contentLength = Number(res.headers.get('content-length') ?? '0');
      const reader = res.body.getReader();
      const ws = fs.createWriteStream(tempPath);

      let received = 0;
      let lastEmit = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            const canContinue = ws.write(Buffer.from(value));
            if (!canContinue) {
              await new Promise<void>((resolve) => ws.once('drain', resolve));
            }
            const now = Date.now();
            if (now - lastEmit > 180) {
              lastEmit = now;
              const progress =
                contentLength > 0 ? Math.min(99, Math.round((received / contentLength) * 100)) : 50;
              this.onProgress({
                key,
                reciterId: reciter.id,
                surahNumber,
                status: 'downloading',
                progress,
                sizeBytes: received,
              });
            }
          }
        }
        await new Promise<void>((resolve, reject) => {
          ws.on('finish', resolve);
          ws.on('error', reject);
          ws.end();
        });
      } catch (streamErr) {
        ws.destroy();
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        throw streamErr;
      }

      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      fs.renameSync(tempPath, finalPath);

      const stat = fs.statSync(finalPath);
      const entry: QuranDownloadEntry = {
        key,
        reciterId: reciter.id,
        surahNumber,
        filePath: finalPath,
        fileName,
        sizeBytes: stat.size,
        downloadedAt: new Date().toISOString(),
      };
      this.entries[key] = entry;
      this.saveManifest();

      this.onProgress({
        key,
        reciterId: reciter.id,
        surahNumber,
        status: 'downloaded',
        progress: 100,
        sizeBytes: stat.size,
      });

      return entry;
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore
        }
      }
      const message =
        controller.signal.aborted
          ? 'Download cancelled'
          : err instanceof Error
            ? err.message
            : 'Download failed';
      this.onProgress({
        key,
        reciterId: reciter.id,
        surahNumber,
        status: controller.signal.aborted ? 'idle' : 'error',
        progress: 0,
        error: controller.signal.aborted ? undefined : message,
      });
      return null;
    } finally {
      this.activeControllers.delete(key);
    }
  }

  cancelDownload(reciterId: string, surahNumber: number): void {
    const key = QuranDownloadService.makeKey(reciterId, surahNumber);
    const controller = this.activeControllers.get(key);
    if (controller) {
      controller.abort();
    }
  }

  deleteDownload(reciterId: string, surahNumber: number): QuranDownloadsSnapshot {
    const key = QuranDownloadService.makeKey(reciterId, surahNumber);
    const entry = this.entries[key];
    if (entry && fs.existsSync(entry.filePath)) {
      try {
        fs.unlinkSync(entry.filePath);
      } catch {
        // ignore
      }
    }
    delete this.entries[key];
    this.saveManifest();
    this.onProgress({
      key,
      reciterId,
      surahNumber,
      status: 'idle',
      progress: 0,
    });
    return this.getSnapshot();
  }

  clearAllDownloads(): QuranDownloadsSnapshot {
    for (const controller of this.activeControllers.values()) {
      controller.abort();
    }
    this.activeControllers.clear();

    for (const entry of Object.values(this.entries)) {
      if (entry.filePath && fs.existsSync(entry.filePath)) {
        try {
          fs.unlinkSync(entry.filePath);
        } catch {
          // ignore
        }
      }
      this.onProgress({
        key: entry.key,
        reciterId: entry.reciterId,
        surahNumber: entry.surahNumber,
        status: 'idle',
        progress: 0,
      });
    }
    this.entries = {};
    this.saveManifest();
    return this.getSnapshot();
  }
}

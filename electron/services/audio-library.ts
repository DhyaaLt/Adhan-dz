import fs from 'node:fs';
import path from 'node:path';
import type { AdhanVoice } from '../../src/shared/types';

const ALLOWED_AUDIO_EXTENSIONS = new Set(['.mp3', '.ogg', '.wav', '.oga', '.m4a']);

export class AudioLibraryService {
  private readonly cacheDir: string;

  constructor(
    private readonly builtInDir: string,
    private readonly customDir: string,
  ) {
    this.cacheDir = path.join(path.dirname(this.customDir), 'adhan-cache');
    fs.mkdirSync(this.customDir, { recursive: true });
    fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  private getCustomManifestPath(): string {
    return path.join(this.customDir, 'custom-manifest.json');
  }

  private readBuiltInManifest(): AdhanVoice[] {
    const builtInPath = path.join(this.builtInDir, 'manifest.json');
    if (!fs.existsSync(builtInPath)) return [];
    try {
      return JSON.parse(fs.readFileSync(builtInPath, 'utf8')) as AdhanVoice[];
    } catch {
      return [];
    }
  }

  listVoices(): AdhanVoice[] {
    const builtIn = this.readBuiltInManifest().map((v) => {
      const safeFile = path.basename(v.file);
      const isCached =
        fs.existsSync(path.join(this.builtInDir, safeFile)) ||
        fs.existsSync(path.join(this.cacheDir, safeFile));
      return { ...v, isCached };
    });

    const customPath = this.getCustomManifestPath();
    let custom: AdhanVoice[] = [];
    if (fs.existsSync(customPath)) {
      try {
        custom = (JSON.parse(fs.readFileSync(customPath, 'utf8')) as AdhanVoice[]).map((v) => ({
          ...v,
          isCached: fs.existsSync(path.join(this.customDir, path.basename(v.file))),
        }));
      } catch {
        custom = [];
      }
    }

    return [...builtIn, ...custom];
  }

  resolveAudioFile(scope: string, rawFileName: string): string | null {
    const fileName = path.basename(decodeURIComponent(rawFileName));
    if (scope === 'custom') {
      const resolved = path.join(this.customDir, fileName);
      return resolved.startsWith(this.customDir) && fs.existsSync(resolved) ? resolved : null;
    }

    const builtInResolved = path.join(this.builtInDir, fileName);
    if (builtInResolved.startsWith(this.builtInDir) && fs.existsSync(builtInResolved)) {
      return builtInResolved;
    }

    const cachedResolved = path.join(this.cacheDir, fileName);
    if (cachedResolved.startsWith(this.cacheDir) && fs.existsSync(cachedResolved)) {
      return cachedResolved;
    }

    // Graceful fallback for online muezzin tracks not yet cached
    const voice = this.readBuiltInManifest().find((v) => path.basename(v.file) === fileName);
    if (voice?.fallbackFile) {
      const fb = path.join(this.builtInDir, path.basename(voice.fallbackFile));
      if (fb.startsWith(this.builtInDir) && fs.existsSync(fb)) {
        return fb;
      }
    }

    return null;
  }

  async cacheMuezzinVoice(voiceId: string): Promise<{ ok: boolean; voices: AdhanVoice[]; error?: string }> {
    const voice = this.readBuiltInManifest().find((v) => v.id === voiceId);
    if (!voice) {
      return { ok: false, voices: this.listVoices(), error: 'Voice not found' };
    }

    const destPath = path.join(this.cacheDir, path.basename(voice.file));
    if (fs.existsSync(destPath) || fs.existsSync(path.join(this.builtInDir, path.basename(voice.file)))) {
      return { ok: true, voices: this.listVoices() };
    }

    let downloadUrl = voice.remoteUrl;
    try {
      if (!downloadUrl && voice.archiveItem) {
        const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(voice.archiveItem)}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as {
            files?: Array<{ name?: string; format?: string }>;
          };
          const audioFiles = (meta.files ?? []).filter((f) => {
            const lower = (f.name ?? '').toLowerCase();
            return lower.endsWith('.mp3') || lower.endsWith('.ogg');
          });
          const q = (voice.archiveQuery ?? '').toLowerCase();
          const match =
            audioFiles.find((f) => (f.name ?? '').toLowerCase().includes(q)) ?? audioFiles[0];
          if (match?.name) {
            downloadUrl = `https://archive.org/download/${encodeURIComponent(voice.archiveItem)}/${encodeURIComponent(match.name).replace(/%2F/g, '/')}`;
          }
        }
      }

      if (!downloadUrl) {
        return {
          ok: false,
          voices: this.listVoices(),
          error: 'Could not resolve remote Adhan audio URL; built-in fallback remains active.',
        };
      }

      const audioRes = await fetch(downloadUrl, { signal: AbortSignal.timeout(20000) });
      if (!audioRes.ok) {
        throw new Error(`HTTP ${audioRes.status}`);
      }
      const buf = Buffer.from(await audioRes.arrayBuffer());
      const tmp = `${destPath}.part`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, destPath);
      return { ok: true, voices: this.listVoices() };
    } catch (err) {
      return {
        ok: false,
        voices: this.listVoices(),
        error: err instanceof Error ? err.message : 'Unable to download muezzin audio',
      };
    }
  }

  importFromPath(sourcePath: string): AdhanVoice | null {
    const ext = path.extname(sourcePath).toLowerCase();
    if (!ALLOWED_AUDIO_EXTENSIONS.has(ext) || !fs.existsSync(sourcePath)) {
      return null;
    }

    fs.mkdirSync(this.customDir, { recursive: true });
    const safeBase = path.basename(sourcePath, ext).replace(/[^a-zA-Z0-9_\- ]/g, '_').trim() || 'Custom Adhan';
    const id = `custom-${Date.now()}`;
    const destFile = `${id}${ext}`;
    fs.copyFileSync(sourcePath, path.join(this.customDir, destFile));

    return this.appendCustomVoice(id, safeBase, destFile);
  }

  importFromBuffer(fileName: string, buffer: ArrayBuffer): AdhanVoice | null {
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
      return null;
    }

    fs.mkdirSync(this.customDir, { recursive: true });
    const safeBase = path.basename(fileName, ext).replace(/[^a-zA-Z0-9_\- ]/g, '_').trim() || 'Custom Adhan';
    const id = `custom-${Date.now()}`;
    const destFile = `${id}${ext}`;
    fs.writeFileSync(path.join(this.customDir, destFile), Buffer.from(buffer));

    return this.appendCustomVoice(id, safeBase, destFile);
  }

  deleteCustomVoice(voiceId: string): AdhanVoice[] {
    const manifestPath = this.getCustomManifestPath();
    if (!fs.existsSync(manifestPath)) {
      return this.listVoices();
    }

    let existing: AdhanVoice[] = [];
    try {
      existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
    } catch {
      existing = [];
    }

    const target = existing.find((v) => v.id === voiceId);
    if (target) {
      const targetPath = path.join(this.customDir, path.basename(target.file));
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    }

    const filtered = existing.filter((v) => v.id !== voiceId);
    fs.writeFileSync(manifestPath, JSON.stringify(filtered, null, 2), 'utf8');
    return this.listVoices();
  }

  private appendCustomVoice(id: string, label: string, destFile: string): AdhanVoice {
    const voice: AdhanVoice = {
      id,
      nameAr: label,
      nameEn: label,
      muezzin: 'Custom Import',
      file: destFile,
      isCustom: true,
      isCached: true,
      mode: 'full',
      license: 'User Imported',
    };

    const manifestPath = this.getCustomManifestPath();
    let existing: AdhanVoice[] = [];
    if (fs.existsSync(manifestPath)) {
      try {
        existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as AdhanVoice[];
      } catch {
        existing = [];
      }
    }

    existing.push(voice);
    fs.writeFileSync(manifestPath, JSON.stringify(existing, null, 2), 'utf8');
    return voice;
  }
}

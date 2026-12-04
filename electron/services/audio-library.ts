import fs from 'node:fs';
import path from 'node:path';
import type { AdhanVoice } from '../../src/shared/types';

const ALLOWED_AUDIO_EXTENSIONS = new Set(['.mp3', '.ogg', '.wav', '.oga', '.m4a']);

export class AudioLibraryService {
  constructor(
    private readonly builtInDir: string,
    private readonly customDir: string,
  ) {
    fs.mkdirSync(this.customDir, { recursive: true });
  }

  private getCustomManifestPath(): string {
    return path.join(this.customDir, 'custom-manifest.json');
  }

  listVoices(): AdhanVoice[] {
    const builtInPath = path.join(this.builtInDir, 'manifest.json');
    let builtIn: AdhanVoice[] = [];
    if (fs.existsSync(builtInPath)) {
      try {
        builtIn = JSON.parse(fs.readFileSync(builtInPath, 'utf8')) as AdhanVoice[];
      } catch {
        builtIn = [];
      }
    }

    const customPath = this.getCustomManifestPath();
    let custom: AdhanVoice[] = [];
    if (fs.existsSync(customPath)) {
      try {
        custom = JSON.parse(fs.readFileSync(customPath, 'utf8')) as AdhanVoice[];
      } catch {
        custom = [];
      }
    }

    return [...builtIn, ...custom];
  }

  resolveAudioFile(scope: string, rawFileName: string): string | null {
    const fileName = path.basename(decodeURIComponent(rawFileName));
    const baseDir = scope === 'custom' ? this.customDir : this.builtInDir;
    const resolved = path.join(baseDir, fileName);
    if (!resolved.startsWith(baseDir) || !fs.existsSync(resolved)) {
      return null;
    }
    return resolved;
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

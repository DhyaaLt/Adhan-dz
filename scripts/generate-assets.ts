import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import pngToIco from 'png-to-ico';
import type { AdhanVoice } from '../src/shared/types';

const ASSETS_DIR = path.resolve(process.cwd(), 'assets');
const ICONS_DIR = path.join(ASSETS_DIR, 'icons');
const ADHAN_DIR = path.join(ASSETS_DIR, 'adhan');

// ---------- Pure Node PNG encoder for crisp icons ----------
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderAppIconRgba(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.46;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Rounded-square squircle mask
      const nx = Math.abs(x + 0.5 - cx) / rOuter;
      const ny = Math.abs(y + 0.5 - cy) / rOuter;
      const squircle = Math.pow(nx, 4.2) + Math.pow(ny, 4.2);

      if (squircle > 1.04) {
        data[idx + 3] = 0;
        continue;
      }

      const edgeAlpha = squircle > 0.96 ? Math.max(0, Math.min(1, (1.04 - squircle) / 0.08)) : 1;

      // Minimalist obsidian black background with subtle vertical depth
      const t = y / size;
      let r = Math.round(9 + 6 * (1 - t));
      let g = Math.round(9 + 6 * (1 - t));
      let b = Math.round(11 + 6 * (1 - t));

      // Crisp inner monochrome hairline ring
      if (squircle > 0.86 && squircle <= 0.93) {
        r = 68;
        g = 68;
        b = 74;
      }

      // Crescent moon (crisp pure white)
      const dx1 = x + 0.5 - (cx - size * 0.02);
      const dy1 = y + 0.5 - cy;
      const d1 = Math.hypot(dx1, dy1);
      const dx2 = x + 0.5 - (cx + size * 0.075);
      const dy2 = y + 0.5 - (cy - size * 0.02);
      const d2 = Math.hypot(dx2, dy2);

      const inCrescent = d1 <= size * 0.26 && d2 >= size * 0.205;

      // 4-point meridian star inside crescent opening
      const sx = x + 0.5 - (cx + size * 0.13);
      const sy = y + 0.5 - (cy - size * 0.02);
      const sr = Math.hypot(sx, sy);
      const ang = Math.atan2(sy, sx);
      const starRadius =
        size * 0.08 * (0.28 + 0.72 * Math.pow(Math.abs(Math.cos(2 * ang)), 3));
      const inStar = sr <= starRadius;

      if (inCrescent || inStar) {
        r = 250;
        g = 250;
        b = 252;
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(255 * edgeAlpha);
    }
  }
  return data;
}

// ---------- Pure Node WAV synthesizer for soft chime / beep ----------
function writeWav(
  filePath: string,
  sampleRate: number,
  durationSec: number,
  renderSample: (t: number) => number,
): void {
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20); // linear PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const clamped = Math.max(-1, Math.min(1, renderSample(t)));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

async function fetchWikimediaCc0Audio(fileTitle: string, destPath: string): Promise<boolean> {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 10_000) return true;
  try {
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitle)}&prop=imageinfo&iiprop=url|extmetadata&format=json`;
    const metaRes = await fetch(apiUrl, { headers: { 'User-Agent': 'Yusr/2.0 (https://github.com/diaa-latrach/adhan-dz)' } });
    if (!metaRes.ok) return false;
    const json = (await metaRes.json()) as {
      query?: { pages?: Record<string, { imageinfo?: Array<{ url?: string; extmetadata?: Record<string, { value?: string }> }> }> };
    };
    const pages = Object.values(json.query?.pages ?? {});
    const info = pages[0]?.imageinfo?.[0];
    const license = info?.extmetadata?.LicenseShortName?.value ?? '';
    if (!/cc0|public domain|pd/i.test(license)) {
      console.warn(`Skipping ${fileTitle}: license "${license}" is not strictly CC0/PD`);
      return false;
    }
    if (!info?.url) return false;
    console.log(`Downloading ${fileTitle} (${license})...`);
    const audioRes = await fetch(info.url, { headers: { 'User-Agent': 'Yusr/2.0' } });
    if (!audioRes.ok) return false;
    const buf = Buffer.from(await audioRes.arrayBuffer());
    fs.writeFileSync(destPath, buf);
    return true;
  } catch (err) {
    console.warn(`Could not fetch ${fileTitle}:`, err);
    return false;
  }
}

async function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  fs.mkdirSync(ADHAN_DIR, { recursive: true });

  // 1. Generate Icons (preserve custom Yusr calligraphy icons if present)
  const hasCustomYusrIcons =
    fs.existsSync(path.join(ICONS_DIR, 'yusr.png')) &&
    fs.existsSync(path.join(ICONS_DIR, 'icon.png')) &&
    fs.existsSync(path.join(ICONS_DIR, 'tray.png')) &&
    fs.existsSync(path.join(ICONS_DIR, 'icon.ico'));

  if (!hasCustomYusrIcons) {
    const png256 = encodeRgbaPng(256, 256, renderAppIconRgba(256));
    const png48 = encodeRgbaPng(48, 48, renderAppIconRgba(48));
    const png32 = encodeRgbaPng(32, 32, renderAppIconRgba(32));
    const png16 = encodeRgbaPng(16, 16, renderAppIconRgba(16));

    fs.writeFileSync(path.join(ICONS_DIR, 'icon.png'), png256);
    fs.writeFileSync(path.join(ICONS_DIR, 'tray.png'), png32);

    const icoBuf = await pngToIco([png256, png48, png32, png16]);
    fs.writeFileSync(path.join(ICONS_DIR, 'icon.ico'), icoBuf);
    console.log('Generated fallback app icons (icon.png, tray.png, icon.ico).');
  } else {
    console.log('Preserving existing Yusr brand icons (icon.png, tray.png, icon.ico).');
  }

  // 2. Synthesize offline guaranteed-PD tones (soft beep, adhkar chime, short takbeer chime)
  writeWav(path.join(ADHAN_DIR, 'soft-beep.wav'), 44100, 1.8, (t) => {
    const env = Math.exp(-t * 2.6) * Math.min(1, t / 0.03);
    const tone1 = Math.sin(2 * Math.PI * 528 * t) * 0.45;
    const tone2 = Math.sin(2 * Math.PI * 792 * t) * 0.22;
    return (tone1 + tone2) * env;
  });

  writeWav(path.join(ADHAN_DIR, 'adhkar-chime.wav'), 44100, 1.2, (t) => {
    const f = t < 0.35 ? 587.33 : 880.0;
    const localT = t < 0.35 ? t : t - 0.35;
    const env = Math.exp(-localT * 4.0) * Math.min(1, localT / 0.02);
    return Math.sin(2 * Math.PI * f * t) * 0.32 * env;
  });

  writeWav(path.join(ADHAN_DIR, 'takbeer-chime.wav'), 44100, 3.2, (t) => {
    const notes = [
      { start: 0.0, freq: 440, dur: 0.7 },
      { start: 0.55, freq: 554.37, dur: 0.8 },
      { start: 1.15, freq: 659.25, dur: 1.8 },
    ];
    let sum = 0;
    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.dur) {
        const dt = t - n.start;
        const env = Math.exp(-dt * 2.1) * Math.min(1, dt / 0.025);
        sum += (Math.sin(2 * Math.PI * n.freq * dt) * 0.38 + Math.sin(2 * Math.PI * n.freq * 2 * dt) * 0.12) * env;
      }
    }
    return sum;
  });

  // 3. Fetch verified CC0 / Public Domain Adhan audio recordings from Wikimedia Commons
  for (const legacy of ['fajr-pd.mp3', 'madinah-pd.mp3']) {
    const p = path.join(ADHAN_DIR, legacy);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  // Synthesize a gentle dawn chime specifically tuned for Fajr wake-up
  writeWav(path.join(ADHAN_DIR, 'fajr-dawn-chime.wav'), 44100, 4.0, (t) => {
    const notes = [
      { start: 0.0, freq: 392.0, dur: 1.2 },
      { start: 0.8, freq: 493.88, dur: 1.2 },
      { start: 1.6, freq: 587.33, dur: 1.4 },
      { start: 2.5, freq: 783.99, dur: 1.5 },
    ];
    let sum = 0;
    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.dur) {
        const dt = t - n.start;
        const env = Math.exp(-dt * 1.8) * Math.min(1, dt / 0.04);
        sum += (Math.sin(2 * Math.PI * n.freq * dt) * 0.35 + Math.sin(2 * Math.PI * n.freq * 1.5 * dt) * 0.1) * env;
      }
    }
    return sum;
  });

  const manifest: AdhanVoice[] = [];
  const cc0Ok = await fetchWikimediaCc0Audio('File:Beautiful_adhan.ogg', path.join(ADHAN_DIR, 'beautiful-adhan-cc0.ogg'));
  if (cc0Ok) {
    manifest.push({
      id: 'beautiful-cc0',
      nameAr: 'أذان عذب (CC0)',
      nameFr: 'Adhan mélodieux (CC0)',
      nameEn: 'Melodious Adhan (CC0)',
      muezzin: 'Adam-synagda (Wikimedia Commons)',
      file: 'beautiful-adhan-cc0.ogg',
      mode: 'full',
      license: 'CC0 1.0 Universal',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg',
    });
  }

  const pdSabahOk = await fetchWikimediaCc0Audio(
    'File:Call_to_prayer_by_Sabah_Fakhry.mp3',
    path.join(ADHAN_DIR, 'sabah-fakhry-pd.mp3'),
  );
  if (pdSabahOk) {
    manifest.push({
      id: 'sabah-fakhry-pd',
      nameAr: 'أذان تقليدي (ملك عام)',
      nameFr: 'Adhan traditionnel (Domaine public)',
      nameEn: 'Traditional Adhan (Public Domain)',
      muezzin: 'Wikimedia Commons (Public Domain)',
      file: 'sabah-fakhry-pd.mp3',
      isFajrRecommended: true,
      mode: 'full',
      license: 'Public Domain',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Call_to_prayer_by_Sabah_Fakhry.mp3',
    });
  }

  // Always include guaranteed built-in synthesized chime/beep options in manifest
  manifest.push(
    {
      id: 'fajr-dawn-chime',
      nameAr: 'نغمة فجر هادئة (مدمجة)',
      nameFr: 'Carillon doux de l’aube (intégré)',
      nameEn: 'Gentle Dawn Chime (Built-in)',
      muezzin: 'Yusr Built-in',
      file: 'fajr-dawn-chime.wav',
      isFajrRecommended: true,
      mode: 'takbeer',
      license: 'CC0 / Built-in Synthesizer',
    },
    {
      id: 'takbeer-chime',
      nameAr: 'نغمة تنبيه ثلاثية هادئة',
      nameFr: 'Carillon doux (3 notes)',
      nameEn: 'Gentle 3-Note Chime',
      muezzin: 'Yusr Built-in',
      file: 'takbeer-chime.wav',
      mode: 'takbeer',
      license: 'CC0 / Built-in Synthesizer',
    },
    {
      id: 'soft-beep',
      nameAr: 'نغمة هادئة جداً',
      nameFr: 'Bip doux',
      nameEn: 'Soft Harmonic Beep',
      muezzin: 'Yusr Built-in',
      file: 'soft-beep.wav',
      mode: 'beep',
      license: 'CC0 / Built-in Synthesizer',
    },
  );

  fs.writeFileSync(path.join(ADHAN_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Wrote assets/adhan/manifest.json with ${manifest.length} entries.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

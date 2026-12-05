import React, { useState } from 'react';
import { Code2, ExternalLink, Github, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import {
  COPYRIGHT,
  DEVELOPER_AVATAR_URL,
  DEVELOPER_NAME,
  GITHUB_REPO_URL,
  GITHUB_URL,
} from '../../../shared/constants';
import { BrandMark } from '../components/BrandMark';

interface Props {
  appVersion: string;
  isDark: boolean;
}

export const DeveloperPage: React.FC<Props> = ({ appVersion, isDark }) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const heroSurface = isDark
    ? 'bg-black border-white/15 text-white'
    : 'bg-[#09090b] border-black text-white';

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/10 text-zinc-100'
    : 'bg-white border-black/10 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  return (
    <div className="space-y-5">
      {/* Developer Hero Profile */}
      <section className={`rounded-3xl border p-7 md:p-8 shadow-2xl ${heroSurface}`}>
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="relative shrink-0">
            {!avatarFailed ? (
              <img
                src={DEVELOPER_AVATAR_URL}
                alt={DEVELOPER_NAME}
                onError={() => setAvatarFailed(true)}
                className="w-24 h-24 rounded-2xl object-cover border border-white/25 bg-zinc-900 grayscale contrast-125"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl border border-white/25 bg-white text-black flex items-center justify-center font-editorial text-3xl font-bold">
                DL
              </div>
            )}
            <div className="absolute -bottom-2 -right-2">
              <BrandMark size={30} />
            </div>
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2.5">
            <div className="text-[11px] uppercase tracking-[0.2em] text-zinc-400 font-semibold">
              Creator &amp; Lead Maintainer · مطوّر التطبيق
            </div>
            <h1 className="font-editorial text-3xl md:text-4xl font-bold">{DEVELOPER_NAME}</h1>
            <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
              Designing clean, distraction-free Islamic desktop software combining astronomical prayer
              accuracy, offline Quran &amp; Warsh Tajweed Mushaf study, authentic Adhkar, and calm
              monochrome ergonomics.
            </p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
              <button
                onClick={() => void window.adhanApi.openExternal(GITHUB_URL)}
                className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-2 transition"
              >
                <Github className="w-4 h-4" />
                <span>GitHub Profile (@DhyaaLt)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => void window.adhanApi.openExternal(GITHUB_REPO_URL)}
                className="px-4 py-2.5 rounded-xl border border-white/20 hover:bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-2 transition"
              >
                <Code2 className="w-4 h-4" />
                <span>Source Repository</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture & Open-Source Credits */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`rounded-2xl border p-5 space-y-2 ${cardSurface}`}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-65">
            <Sparkles className="w-4 h-4" />
            <span>Yusr Desktop</span>
          </div>
          <div className="font-editorial text-xl font-bold">Version {appVersion}</div>
          <p className="text-xs opacity-65 leading-relaxed">
            Built with Electron, TypeScript, React, Tailwind CSS, Vite, and the Adhan astronomical
            calculation library.
          </p>
        </div>

        <div className={`rounded-2xl border p-5 space-y-2 ${cardSurface}`}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-65">
            <ShieldCheck className="w-4 h-4" />
            <span>Privacy &amp; Offline First</span>
          </div>
          <div className="font-editorial text-xl font-bold">Local Persistence</div>
          <p className="text-xs opacity-65 leading-relaxed">
            Prayer schedules, downloaded Quran MP3s, Warsh Mushaf caches, Bookmarks, and Istighfar
            counters stay safely in your local userData folder.
          </p>
        </div>

        <div className={`rounded-2xl border p-5 space-y-2 ${cardSurface}`}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-65">
            <HeartHandshake className="w-4 h-4" />
            <span>Open Licenses</span>
          </div>
          <div className="font-editorial text-xl font-bold">MIT License</div>
          <p className="text-xs opacity-65 leading-relaxed">
            {COPYRIGHT}. Uses CC0/PD audio tones, Open Islamic APIs, GeoNames data (CC BY 4.0), and
            OFL-1.1 Arabic fonts.
          </p>
          <button
            onClick={() => void window.adhanApi.openExternal(`${GITHUB_REPO_URL}/blob/main/CREDITS.md`)}
            className={`mt-1 px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${secondaryBtn}`}
          >
            <span>View Credits</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Quick Action */}
      <section className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-3 ${cardSurface}`}>
        <div className="text-xs opacity-75">
          Found an issue or want to suggest a feature for Yusr (يُسْر)? Open an issue or star the
          project on GitHub.
        </div>
        <button
          onClick={() => void window.adhanApi.openExternal(GITHUB_URL)}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${primaryBtn}`}
        >
          <span>Visit github.com/DhyaaLt</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};

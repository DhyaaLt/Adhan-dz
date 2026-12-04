import React from 'react';
import { UI_STRINGS } from '../../../shared/i18n';
import type { UpdaterState } from '../../../shared/types';

export const UpdateCard: React.FC<{
  state: UpdaterState;
  isDark: boolean;
  onDismiss: () => void;
}> = ({ state, isDark, onDismiss }) => {
  if (state.phase === 'idle' || state.phase === 'up_to_date' || state.phase === 'checking') {
    return null;
  }

  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/20 text-white'
    : 'bg-white border-black/20 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/20 text-zinc-300 hover:bg-white/10'
    : 'border-black/15 text-zinc-700 hover:bg-black/5';

  return (
    <div className={`fixed bottom-6 right-6 z-50 w-80 rounded-2xl border p-4 shadow-2xl ${cardSurface}`}>
      {state.phase === 'available' && (
        <>
          <div className="font-bold text-sm mb-0.5">{UI_STRINGS.updateAvailable}</div>
          <div className="text-xs font-mono opacity-60 mb-2.5">v{state.version}</div>
          {state.releaseNotes && (
            <div className="text-xs opacity-75 mb-3 leading-relaxed line-clamp-3">
              {String(state.releaseNotes).replace(/<[^>]+>/g, ' ').slice(0, 200)}
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => void window.adhanApi.downloadUpdate()}
              className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${primaryBtn}`}
            >
              {UI_STRINGS.updateInstall}
            </button>
            <button
              onClick={onDismiss}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition ${secondaryBtn}`}
            >
              {UI_STRINGS.updateLater}
            </button>
          </div>
        </>
      )}

      {state.phase === 'downloading' && (
        <>
          <div className="font-bold text-sm mb-1">{UI_STRINGS.updateDownloading}</div>
          <div className="w-full bg-current/10 rounded-full h-1.5 mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${isDark ? 'bg-white' : 'bg-black'}`}
              style={{ width: `${Math.round(state.percent)}%` }}
            />
          </div>
          <div className="text-xs font-mono opacity-60 mt-1.5">{Math.round(state.percent)}%</div>
        </>
      )}

      {state.phase === 'ready' && (
        <>
          <div className="font-bold text-sm mb-0.5">{UI_STRINGS.updateReady}</div>
          <div className="text-xs font-mono opacity-60 mb-3">v{state.version}</div>
          <button
            onClick={() => void window.adhanApi.quitAndInstall()}
            className={`w-full px-3 py-2 rounded-xl text-xs font-semibold transition ${primaryBtn}`}
          >
            {UI_STRINGS.updateRestartInstall}
          </button>
        </>
      )}

      {state.phase === 'error' && (
        <>
          <div className="font-bold text-sm mb-1">{UI_STRINGS.updateError}</div>
          <div className="text-xs opacity-65 mb-2.5 line-clamp-2">{state.message}</div>
          <button onClick={onDismiss} className="text-xs underline opacity-75 hover:opacity-100">
            {UI_STRINGS.close}
          </button>
        </>
      )}
    </div>
  );
};

export const WhatsNewCard: React.FC<{
  version: string;
  isDark: boolean;
  onDismiss: () => void;
}> = ({ version, isDark, onDismiss }) => {
  const cardSurface = isDark
    ? 'bg-[#0b0b0d] border-white/20 text-white'
    : 'bg-white border-black/20 text-zinc-900';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${cardSurface}`}>
        <div className="font-editorial text-xl font-bold mb-1">{UI_STRINGS.whatsNewTitle}</div>
        <div className="text-xs font-mono opacity-55 mb-4">Version {version}</div>
        <p className="text-sm opacity-80 leading-relaxed mb-5">
          Adhan DZ has been updated to v{version} with the unified English monochrome experience,
          global city & timezone support, per-prayer alert modes, and the Holy Quran Audio Player.
        </p>
        <button
          onClick={onDismiss}
          className={`w-full px-4 py-2.5 rounded-xl text-sm font-semibold transition ${primaryBtn}`}
        >
          {UI_STRINGS.whatsNewDismiss}
        </button>
      </div>
    </div>
  );
};

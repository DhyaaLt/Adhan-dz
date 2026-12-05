import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSurahAudioUrl, QURAN_RECITERS, SURAHS } from '../../../shared/quran';
import type {
  AppSettings,
  QuranDownloadEntry,
  QuranDownloadProgress,
  QuranPlaybackPreferences,
  QuranReciter,
  SurahMeta,
} from '../../../shared/types';

export type StreamStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export function makeDownloadKey(reciterId: string, surahNumber: number): string {
  return `${reciterId}:${surahNumber}`;
}

export interface QuranAudioController {
  reciter: QuranReciter;
  surah: SurahMeta;
  prefs: QuranPlaybackPreferences;
  status: StreamStatus;
  errorMessage: string | null;
  currentTime: number;
  duration: number;
  bufferedFraction: number;
  isPlayingOffline: boolean;
  downloadEntries: Record<string, QuranDownloadEntry>;
  downloadStates: Record<string, QuranDownloadProgress>;
  totalDownloadedBytes: number;
  selectSurah: (surahNumber: number, autoplay?: boolean) => void;
  selectReciter: (reciterId: string, autoplay?: boolean) => void;
  togglePlayPause: () => void;
  playNextSurah: () => void;
  playPrevSurah: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  toggleRepeatSurah: () => void;
  toggleAutoPlayNext: () => void;
  retryStream: () => void;
  downloadSurah: (reciterId: string, surahNumber: number) => Promise<void>;
  cancelDownload: (reciterId: string, surahNumber: number) => Promise<void>;
  deleteDownload: (reciterId: string, surahNumber: number) => Promise<void>;
  clearAllDownloads: () => Promise<void>;
}

export function useQuranAudio(
  settings: AppSettings | null,
  onPersistQuran: (next: QuranPlaybackPreferences) => Promise<void>,
): QuranAudioController {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prefsRef = useRef<QuranPlaybackPreferences | null>(null);
  const lastSavedPosRef = useRef<number>(0);
  const pendingSeekRef = useRef<number | null>(null);
  const downloadEntriesRef = useRef<Record<string, QuranDownloadEntry>>({});

  const [status, setStatus] = useState<StreamStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedFraction, setBufferedFraction] = useState(0);
  const [isPlayingOffline, setIsPlayingOffline] = useState(false);

  const [downloadEntries, setDownloadEntries] = useState<Record<string, QuranDownloadEntry>>({});
  const [downloadStates, setDownloadStates] = useState<Record<string, QuranDownloadProgress>>({});
  const [totalDownloadedBytes, setTotalDownloadedBytes] = useState(0);

  const prefs = useMemo<QuranPlaybackPreferences>(
    () =>
      settings?.quran ?? {
        reciterId: QURAN_RECITERS[0].id,
        surahNumber: 1,
        positionSeconds: 0,
        volume: 0.85,
        muted: false,
        playbackRate: 1,
        repeatSurah: false,
        autoPlayNext: true,
      },
    [settings?.quran],
  );

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const applyDownloadsSnapshot = useCallback(
    (snap: { entries: QuranDownloadEntry[]; totalBytes: number }) => {
      const map: Record<string, QuranDownloadEntry> = {};
      const stateMap: Record<string, QuranDownloadProgress> = {};
      for (const e of snap.entries) {
        map[e.key] = e;
        stateMap[e.key] = {
          key: e.key,
          reciterId: e.reciterId,
          surahNumber: e.surahNumber,
          status: 'downloaded',
          progress: 100,
          sizeBytes: e.sizeBytes,
        };
      }
      downloadEntriesRef.current = map;
      setDownloadEntries(map);
      setTotalDownloadedBytes(snap.totalBytes);
      setDownloadStates((prev) => {
        const merged: Record<string, QuranDownloadProgress> = { ...stateMap };
        for (const [k, v] of Object.entries(prev)) {
          if (v.status === 'downloading' || v.status === 'error') {
            merged[k] = v;
          }
        }
        return merged;
      });
    },
    [],
  );

  useEffect(() => {
    window.adhanApi
      .listQuranDownloads()
      .then(applyDownloadsSnapshot)
      .catch(() => undefined);

    const unsub = window.adhanApi.onQuranDownloadProgress((ev) => {
      setDownloadStates((prev) => ({ ...prev, [ev.key]: ev }));
      if (ev.status === 'downloaded' || ev.status === 'idle') {
        window.adhanApi
          .listQuranDownloads()
          .then(applyDownloadsSnapshot)
          .catch(() => undefined);
      }
    });
    return () => unsub();
  }, [applyDownloadsSnapshot]);

  const reciter = useMemo(
    () => QURAN_RECITERS.find((r) => r.id === prefs.reciterId) ?? QURAN_RECITERS[0],
    [prefs.reciterId],
  );

  const surah = useMemo(
    () => SURAHS.find((s) => s.number === prefs.surahNumber) ?? SURAHS[0],
    [prefs.surahNumber],
  );

  const persistPatch = useCallback(
    (patch: Partial<QuranPlaybackPreferences>) => {
      const base = prefsRef.current;
      if (!base) return;
      const merged = { ...base, ...patch };
      prefsRef.current = merged;
      void onPersistQuran(merged);
    },
    [onPersistQuran],
  );

  const resolvePlaybackSource = useCallback((targetReciter: QuranReciter, targetSurahNum: number) => {
    const key = makeDownloadKey(targetReciter.id, targetSurahNum);
    const local = downloadEntriesRef.current[key];
    if (local) {
      const padded = String(targetSurahNum).padStart(3, '0');
      return {
        url: `adhan-media://quran/${encodeURIComponent(targetReciter.id)}/${padded}.mp3`,
        offline: true,
      };
    }
    return {
      url: buildSurahAudioUrl(targetReciter, targetSurahNum),
      offline: false,
    };
  }, []);

  const loadSource = useCallback(
    (targetReciter: QuranReciter, targetSurahNum: number, resumeSeconds: number, autoplay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      setErrorMessage(null);
      setBufferedFraction(0);
      setDuration(0);
      setCurrentTime(resumeSeconds);
      pendingSeekRef.current = resumeSeconds > 0 ? resumeSeconds : null;

      const { url, offline } = resolvePlaybackSource(targetReciter, targetSurahNum);
      setIsPlayingOffline(offline);

      if (audio.src !== url) {
        audio.src = url;
        audio.load();
      } else if (resumeSeconds > 0 && Number.isFinite(audio.duration) && resumeSeconds < audio.duration) {
        audio.currentTime = resumeSeconds;
        pendingSeekRef.current = null;
      }

      if (autoplay) {
        setStatus('loading');
        audio.play().catch(() => {
          setStatus('error');
          setErrorMessage(
            offline
              ? 'Could not start offline audio playback.'
              : navigator.onLine
                ? 'Playback could not start. Check your audio device or try another reciter.'
                : 'You appear to be offline. Download this Surah or connect to stream Quran recitations.',
          );
        });
      } else {
        setStatus('paused');
      }
    },
    [resolvePlaybackSource],
  );

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onLoadedMetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      setDuration(dur);
      if (pendingSeekRef.current !== null && dur > 0) {
        const clamped = Math.min(pendingSeekRef.current, Math.max(0, dur - 2));
        audio.currentTime = clamped;
        setCurrentTime(clamped);
        pendingSeekRef.current = null;
      }
    };

    const onWaiting = () => setStatus('loading');
    const onPlaying = () => {
      setErrorMessage(null);
      setStatus('playing');
    };
    const onPause = () => {
      if (!audio.ended) {
        setStatus('paused');
      }
      if (prefsRef.current) {
        lastSavedPosRef.current = Math.floor(audio.currentTime);
        persistPatch({ positionSeconds: Math.floor(audio.currentTime) });
      }
    };
    const onTimeUpdate = () => {
      const nowSec = audio.currentTime;
      setCurrentTime(nowSec);
      if (audio.buffered.length > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
        const end = audio.buffered.end(audio.buffered.length - 1);
        setBufferedFraction(Math.max(0, Math.min(1, end / audio.duration)));
      }
      if (Math.abs(nowSec - lastSavedPosRef.current) >= 5 && prefsRef.current) {
        lastSavedPosRef.current = Math.floor(nowSec);
        persistPatch({ positionSeconds: Math.floor(nowSec) });
      }
    };

    const onError = () => {
      setStatus('error');
      setErrorMessage(
        navigator.onLine
          ? 'Unable to load audio stream from the reciter server. Please retry or download for offline playback.'
          : 'Offline mode detected. Download Surahs while online for uninterrupted offline playback.',
      );
    };

    const onEnded = () => {
      const cur = prefsRef.current;
      if (!cur) return;
      if (cur.repeatSurah) {
        audio.currentTime = 0;
        setCurrentTime(0);
        audio.play().catch(() => setStatus('paused'));
        return;
      }
      if (cur.autoPlayNext) {
        const nextNum = cur.surahNumber >= 114 ? 1 : cur.surahNumber + 1;
        const nextReciter = QURAN_RECITERS.find((r) => r.id === cur.reciterId) ?? QURAN_RECITERS[0];
        persistPatch({ surahNumber: nextNum, positionSeconds: 0 });
        loadSource(nextReciter, nextNum, 0, true);
        return;
      }
      setStatus('paused');
      setCurrentTime(0);
      persistPatch({ positionSeconds: 0 });
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
  }, [loadSource, persistPatch]);

  const initializedRef = useRef(false);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !settings) return;
    audio.volume = prefs.muted ? 0 : Math.max(0, Math.min(1, prefs.volume));
    audio.playbackRate = prefs.playbackRate;

    if (!initializedRef.current) {
      initializedRef.current = true;
      setCurrentTime(prefs.positionSeconds);
      loadSource(reciter, prefs.surahNumber, prefs.positionSeconds, false);
    }
  }, [loadSource, prefs.muted, prefs.playbackRate, prefs.positionSeconds, prefs.surahNumber, prefs.volume, reciter, settings]);

  const selectSurah = useCallback(
    (surahNumber: number, autoplay = true) => {
      const safeNum = Math.max(1, Math.min(114, surahNumber));
      lastSavedPosRef.current = 0;
      persistPatch({ surahNumber: safeNum, positionSeconds: 0 });
      loadSource(reciter, safeNum, 0, autoplay);
    },
    [loadSource, persistPatch, reciter],
  );

  const selectReciter = useCallback(
    (reciterId: string, autoplay = true) => {
      const target = QURAN_RECITERS.find((r) => r.id === reciterId) ?? QURAN_RECITERS[0];
      lastSavedPosRef.current = 0;
      persistPatch({ reciterId: target.id, positionSeconds: 0 });
      loadSource(target, prefs.surahNumber, 0, autoplay);
    },
    [loadSource, persistPatch, prefs.surahNumber],
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.src) {
      loadSource(reciter, prefs.surahNumber, prefs.positionSeconds, true);
      return;
    }
    if (audio.paused) {
      setErrorMessage(null);
      setStatus('loading');
      audio.play().catch(() => {
        setStatus('error');
        setErrorMessage(
          navigator.onLine
            ? 'Unable to start audio stream. Please retry.'
            : 'Offline mode detected. Download Surahs or connect to stream Quran audio.',
        );
      });
    } else {
      audio.pause();
    }
  }, [loadSource, prefs.positionSeconds, prefs.surahNumber, reciter]);

  const playNextSurah = useCallback(() => {
    const nextNum = prefs.surahNumber >= 114 ? 1 : prefs.surahNumber + 1;
    selectSurah(nextNum, true);
  }, [prefs.surahNumber, selectSurah]);

  const playPrevSurah = useCallback(() => {
    const prevNum = prefs.surahNumber <= 1 ? 114 : prefs.surahNumber - 1;
    selectSurah(prevNum, true);
  }, [prefs.surahNumber, selectSurah]);

  const seekTo = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const clamped = Math.max(0, Math.min(duration || seconds, seconds));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      lastSavedPosRef.current = Math.floor(clamped);
      persistPatch({ positionSeconds: Math.floor(clamped) });
    },
    [duration, persistPatch],
  );

  const setVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(1, volume));
      if (audioRef.current) {
        audioRef.current.volume = clamped;
      }
      persistPatch({ volume: clamped, muted: clamped === 0 });
    },
    [persistPatch],
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !prefs.muted;
    if (audioRef.current) {
      audioRef.current.volume = nextMuted ? 0 : prefs.volume;
    }
    persistPatch({ muted: nextMuted });
  }, [persistPatch, prefs.muted, prefs.volume]);

  const setPlaybackRate = useCallback(
    (rate: number) => {
      if (audioRef.current) {
        audioRef.current.playbackRate = rate;
      }
      persistPatch({ playbackRate: rate });
    },
    [persistPatch],
  );

  const toggleRepeatSurah = useCallback(() => {
    persistPatch({ repeatSurah: !prefs.repeatSurah });
  }, [persistPatch, prefs.repeatSurah]);

  const toggleAutoPlayNext = useCallback(() => {
    persistPatch({ autoPlayNext: !prefs.autoPlayNext });
  }, [persistPatch, prefs.autoPlayNext]);

  const retryStream = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = '';
    loadSource(reciter, prefs.surahNumber, currentTime, true);
  }, [currentTime, loadSource, prefs.surahNumber, reciter]);

  const downloadSurah = useCallback(async (reciterId: string, surahNumber: number) => {
    await window.adhanApi.downloadQuranSurah(reciterId, surahNumber);
  }, []);

  const cancelDownload = useCallback(async (reciterId: string, surahNumber: number) => {
    await window.adhanApi.cancelQuranDownload(reciterId, surahNumber);
  }, []);

  const deleteDownload = useCallback(async (reciterId: string, surahNumber: number) => {
    const snap = await window.adhanApi.deleteQuranDownload(reciterId, surahNumber);
    applyDownloadsSnapshot(snap);
  }, [applyDownloadsSnapshot]);

  const clearAllDownloads = useCallback(async () => {
    const snap = await window.adhanApi.clearQuranDownloads();
    applyDownloadsSnapshot(snap);
  }, [applyDownloadsSnapshot]);

  return {
    reciter,
    surah,
    prefs,
    status,
    errorMessage,
    currentTime,
    duration,
    bufferedFraction,
    isPlayingOffline,
    downloadEntries,
    downloadStates,
    totalDownloadedBytes,
    selectSurah,
    selectReciter,
    togglePlayPause,
    playNextSurah,
    playPrevSurah,
    seekTo,
    setVolume,
    toggleMute,
    setPlaybackRate,
    toggleRepeatSurah,
    toggleAutoPlayNext,
    retryStream,
    downloadSurah,
    cancelDownload,
    deleteDownload,
    clearAllDownloads,
  };
}

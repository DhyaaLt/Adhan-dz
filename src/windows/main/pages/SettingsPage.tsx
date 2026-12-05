import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calculator,
  Check,
  Download,
  ExternalLink,
  Info,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  Volume2,
} from 'lucide-react';
import { DEVELOPER_NAME, GITHUB_URL } from '../../../shared/constants';
import { CALCULATION_PRESETS } from '../../../shared/defaults';
import {
  ADHKAR_CATEGORY_LABELS,
  NOTIFICATION_MODE_LABELS,
  PRAYER_LABELS,
  UI_STRINGS,
} from '../../../shared/i18n';
import type {
  AdhanVoice,
  AdhkarCategory,
  AppSettings,
  CalculationMethodId,
  City,
  DaytimePeriod,
  HighLatitudeRuleId,
  MonitorInfo,
  ObligatoryPrayerName,
  PrayerName,
  PrayerNotificationMode,
  UpdaterState,
} from '../../../shared/types';
import { BrandMark } from '../components/BrandMark';

type SettingsSection =
  | 'general'
  | 'location'
  | 'calculation'
  | 'adhan'
  | 'adhkar'
  | 'notches'
  | 'about';

interface Props {
  settings: AppSettings;
  activeCity: City;
  activeTimezone: string;
  voices: AdhanVoice[];
  monitors: MonitorInfo[];
  isDark: boolean;
  initialSection?: SettingsSection;
  appVersion: string;
  scheduleCacheCount: number;
  updaterState: UpdaterState;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onResetSettings: () => Promise<void>;
  onOpenCityPicker: () => void;
  onCheckForUpdates: () => void;
  onOpenDeveloper: () => void;
}

const ALL_PRAYERS: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const OBLIGATORY: ObligatoryPrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ADHKAR_CATS = Object.keys(ADHKAR_CATEGORY_LABELS) as AdhkarCategory[];
const PRE_ADHAN_PRESETS = [0, 5, 10, 15, 30];

export const SettingsPage: React.FC<Props> = ({
  settings,
  activeCity,
  activeTimezone,
  voices,
  monitors,
  isDark,
  initialSection = 'general',
  appVersion,
  scheduleCacheCount,
  updaterState,
  onSaveSettings,
  onResetSettings,
  onOpenCityPicker,
  onCheckForUpdates,
  onOpenDeveloper,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [dragActive, setDragActive] = useState(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [cachingVoiceId, setCachingVoiceId] = useState<string | null>(null);
  const [voiceCacheMessage, setVoiceCacheMessage] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const handleCacheVoice = async (voiceId: string) => {
    setCachingVoiceId(voiceId);
    setVoiceCacheMessage(null);
    try {
      const res = await window.adhanApi.cacheMuezzinVoice(voiceId);
      setVoiceCacheMessage(
        res.ok
          ? 'Muezzin audio cached locally for offline playback.'
          : res.error ?? 'Could not download audio now; built-in offline fallback active.',
      );
    } finally {
      setCachingVoiceId(null);
    }
  };

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const stopVoicePreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPreviewingVoiceId(null);
  };

  useEffect(() => {
    return () => stopVoicePreview();
  }, []);

  const toggleVoicePreview = (voiceId: string) => {
    if (previewingVoiceId === voiceId) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();
    const voice = voices.find((v) => v.id === voiceId);
    if (!voice) return;
    const scope = voice.isCustom ? 'custom' : 'builtin';
    const audio = new Audio(`adhan-media://${scope}/${encodeURIComponent(voice.file)}`);
    audio.volume = Math.max(0.05, Math.min(1, settings.adhan.volume));
    audio.addEventListener('ended', () => setPreviewingVoiceId(null));
    audio.addEventListener('error', () => setPreviewingVoiceId(null));
    previewAudioRef.current = audio;
    setPreviewingVoiceId(voice.id);
    audio.play().catch(() => setPreviewingVoiceId(null));
  };

  const cardClass = `rounded-2xl border p-5 space-y-4 ${
    isDark ? 'bg-[#0b0b0d] border-white/10 text-zinc-100' : 'bg-white border-black/10 text-zinc-900'
  }`;

  const inputClass = `px-3 py-2 rounded-xl border outline-none text-sm transition ${
    isDark
      ? 'bg-black border-white/15 text-white focus:border-white/40'
      : 'bg-zinc-50 border-black/15 text-zinc-900 focus:border-black'
  }`;

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  const checkboxClass = `w-4 h-4 cursor-pointer ${isDark ? 'accent-white' : 'accent-black'}`;
  const rangeClass = `w-full cursor-pointer ${isDark ? 'accent-white' : 'accent-black'}`;

  const sections: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: UI_STRINGS.settingsGeneral, icon: <Sliders className="w-4 h-4" /> },
    { id: 'location', label: UI_STRINGS.settingsLocation, icon: <MapPin className="w-4 h-4" /> },
    { id: 'calculation', label: UI_STRINGS.settingsCalculation, icon: <Calculator className="w-4 h-4" /> },
    { id: 'adhan', label: UI_STRINGS.settingsAdhan, icon: <Bell className="w-4 h-4" /> },
    { id: 'adhkar', label: UI_STRINGS.settingsAdhkar, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'notches', label: UI_STRINGS.settingsNotches, icon: <Layers className="w-4 h-4" /> },
    { id: 'about', label: UI_STRINGS.settingsAbout, icon: <Info className="w-4 h-4" /> },
  ];

  const handleDropAudio = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const imported = await window.adhanApi.importAudioFromDrop(file);
    if (imported) {
      await onSaveSettings({ adhan: { ...settings.adhan, voiceId: imported.id } });
    }
  };

  return (
    <div className="flex flex-col md:flex-row gap-5">
      {/* Sub-navigation */}
      <aside className="md:w-56 shrink-0 space-y-1">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
              section === s.id
                ? isDark
                  ? 'bg-white text-black shadow'
                  : 'bg-black text-white shadow'
                : isDark
                  ? 'hover:bg-white/6 text-zinc-400 hover:text-white'
                  : 'hover:bg-black/5 text-zinc-600 hover:text-black'
            }`}
          >
            {s.icon}
            <span>{s.label}</span>
          </button>
        ))}
      </aside>

      {/* Active Section Content */}
      <div className="flex-1 space-y-4">
        {section === 'general' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsGeneral}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.theme}
                </span>
                <select
                  value={settings.general.theme}
                  onChange={(e) =>
                    void onSaveSettings({
                      general: {
                        ...settings.general,
                        theme: e.target.value as AppSettings['general']['theme'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="dark">{UI_STRINGS.themeDark}</option>
                  <option value="light">{UI_STRINGS.themeLight}</option>
                  <option value="system">{UI_STRINGS.themeSystem}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.timeFormat}
                </span>
                <select
                  value={settings.general.timeFormat}
                  onChange={(e) =>
                    void onSaveSettings({
                      general: {
                        ...settings.general,
                        timeFormat: e.target.value as AppSettings['general']['timeFormat'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="24h">{UI_STRINGS.timeFormat24h}</option>
                  <option value="12h">{UI_STRINGS.timeFormat12h}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.digits}
                </span>
                <select
                  value={settings.general.digitStyle}
                  onChange={(e) =>
                    void onSaveSettings({
                      general: {
                        ...settings.general,
                        digitStyle: e.target.value as AppSettings['general']['digitStyle'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="western">{UI_STRINGS.digitsWestern}</option>
                  <option value="arabic">{UI_STRINGS.digitsArabic}</option>
                </select>
              </label>
            </div>

            <div className="space-y-3 pt-3 border-t border-current/10">
              {(
                [
                  ['reactiveBackground', UI_STRINGS.reactiveBackground],
                  ['quietMode', UI_STRINGS.quietModeToggle],
                  ['autoStart', UI_STRINGS.autoStart],
                  ['startMinimized', UI_STRINGS.startMinimized],
                  ['minimizeToTray', UI_STRINGS.minimizeToTray],
                  ['autoUpdateEnabled', UI_STRINGS.autoUpdateEnabled],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 cursor-pointer text-sm">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.general[key]}
                    onChange={(e) =>
                      void onSaveSettings({
                        general: { ...settings.general, [key]: e.target.checked },
                      })
                    }
                    className={checkboxClass}
                  />
                </label>
              ))}

              {settings.general.reactiveBackground && (
                <label className="block space-y-1.5 text-sm pt-2 border-t border-current/10">
                  <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                    {UI_STRINGS.reactivePreview}
                  </span>
                  <select
                    value={settings.general.reactiveBackgroundPreview ?? 'auto'}
                    onChange={(e) =>
                      void onSaveSettings({
                        general: {
                          ...settings.general,
                          reactiveBackgroundPreview: e.target.value as DaytimePeriod | 'auto',
                        },
                      })
                    }
                    className={`w-full sm:w-72 ${inputClass}`}
                  >
                    <option value="auto">{UI_STRINGS.reactiveAuto}</option>
                    <option value="fajr">Fajr Dawn (الفجر)</option>
                    <option value="sunrise">Sunrise &amp; Morning (الشروق)</option>
                    <option value="dhuhr">Midday Zenith (الظهر)</option>
                    <option value="asr">Late Afternoon (العصر)</option>
                    <option value="maghrib">Maghrib Dusk (المغرب)</option>
                    <option value="isha">Night Sky (العشاء)</option>
                  </select>
                </label>
              )}
            </div>

            <div className="pt-3 border-t border-current/10 flex justify-end">
              <button
                onClick={() => void onResetSettings()}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${secondaryBtn}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Settings</span>
              </button>
            </div>
          </div>
        )}

        {section === 'location' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsLocation}</h3>
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-current/15 bg-current/[0.03]">
              <div className="space-y-1">
                <div className="font-bold text-base">
                  {settings.location.useCustomCoords
                    ? settings.location.customNameLat
                    : activeCity.isGlobal
                      ? `${activeCity.nameLat}, ${activeCity.country ?? activeCity.wilayaLat}`
                      : `${activeCity.nameLat} (${activeCity.wilayaCode} · Algeria)`}
                </div>
                <div className="text-xs opacity-65 font-mono">
                  {settings.location.useCustomCoords
                    ? `${settings.location.customLat}, ${settings.location.customLng} · ${activeTimezone}`
                    : `${activeCity.lat.toFixed(4)}, ${activeCity.lng.toFixed(4)} · ${activeTimezone}`}
                </div>
                <div className="text-[11px] opacity-50">
                  Mode: {settings.location.mode === 'auto' ? 'Auto-Detected' : 'Manual Selection'}
                </div>
              </div>
              <button onClick={onOpenCityPicker} className={`px-4 py-2 rounded-xl text-xs font-semibold ${primaryBtn}`}>
                {UI_STRINGS.chooseCity}
              </button>
            </div>
          </div>
        )}

        {section === 'calculation' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsCalculation}</h3>

            <label className="space-y-1.5 text-sm block">
              <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                {UI_STRINGS.calculationMethod}
              </span>
              <select
                value={settings.calculation.method}
                onChange={(e) => {
                  const m = e.target.value as CalculationMethodId;
                  const preset = CALCULATION_PRESETS[m];
                  void onSaveSettings({
                    calculation: {
                      ...settings.calculation,
                      method: m,
                      fajrAngle: preset.fajrAngle,
                      ishaAngle: preset.ishaAngle,
                    },
                  });
                }}
                className={`w-full ${inputClass}`}
              >
                {Object.values(CALCULATION_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.labelEn}
                  </option>
                ))}
              </select>
              <span className="text-[11px] opacity-55 block">
                {CALCULATION_PRESETS[settings.calculation.method].description}
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.fajrAngle}
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={settings.calculation.fajrAngle}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        method: 'custom',
                        fajrAngle: Number(e.target.value) || 18,
                      },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.ishaAngle}
                </span>
                <input
                  type="number"
                  step="0.1"
                  value={settings.calculation.ishaAngle}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        method: 'custom',
                        ishaAngle: Number(e.target.value) || 17,
                      },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.asrMethod}
                </span>
                <select
                  value={settings.calculation.asrSchool}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        asrSchool: e.target.value as AppSettings['calculation']['asrSchool'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="standard">{UI_STRINGS.asrStandard}</option>
                  <option value="hanafi">{UI_STRINGS.asrHanafi}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.highLatRule}
                </span>
                <select
                  value={settings.calculation.highLatitudeRule}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        highLatitudeRule: e.target.value as HighLatitudeRuleId,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="none">{UI_STRINGS.highLatNone}</option>
                  <option value="middle_of_the_night">{UI_STRINGS.highLatMiddle}</option>
                  <option value="seventh_of_the_night">{UI_STRINGS.highLatSeventh}</option>
                  <option value="twilight_angle">{UI_STRINGS.highLatAngle}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.hijriAdjust}
                </span>
                <select
                  value={settings.calculation.hijriAdjustment}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        hijriAdjustment: Number(e.target.value),
                      },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                >
                  {[-2, -1, 0, 1, 2].map((d) => (
                    <option key={d} value={d}>
                      {d > 0 ? `+${d}` : d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.imsakMinutes}
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={settings.calculation.imsakOffsetMinutes}
                  onChange={(e) =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        imsakOffsetMinutes: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>
            </div>

            <label className="flex items-center justify-between gap-2 text-sm pt-2 cursor-pointer">
              <span>{UI_STRINGS.showOptionalTimes}</span>
              <input
                type="checkbox"
                checked={settings.calculation.showOptionalTimes}
                onChange={(e) =>
                  void onSaveSettings({
                    calculation: {
                      ...settings.calculation,
                      showOptionalTimes: e.target.checked,
                    },
                  })
                }
                className={checkboxClass}
              />
            </label>

            <div className="pt-3 border-t border-current/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{UI_STRINGS.offsetsTitle}</span>
                <button
                  type="button"
                  onClick={() =>
                    void onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        offsets: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
                      },
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${secondaryBtn}`}
                >
                  {UI_STRINGS.resetOffsets}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {ALL_PRAYERS.map((p) => (
                  <label key={p} className="text-xs space-y-1">
                    <span className="opacity-65 block font-semibold">{PRAYER_LABELS[p]}</span>
                    <input
                      type="number"
                      min={-30}
                      max={30}
                      value={settings.calculation.offsets[p]}
                      onChange={(e) =>
                        void onSaveSettings({
                          calculation: {
                            ...settings.calculation,
                            offsets: {
                              ...settings.calculation.offsets,
                              [p]: Math.max(-30, Math.min(30, Number(e.target.value) || 0)),
                            },
                          },
                        })
                      }
                      className={`w-full font-mono ${inputClass}`}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'adhan' && (
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsAdhan}</h3>
              {previewingVoiceId && (
                <button
                  onClick={stopVoicePreview}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${primaryBtn}`}
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{UI_STRINGS.stopPreview}</span>
                </button>
              )}
            </div>

            {/* Audio Voices + Inline Previews */}
            <div className="grid grid-cols-1 gap-3.5">
              {(
                [
                  ['voiceId', UI_STRINGS.adhanVoices],
                  ['fajrVoiceId', UI_STRINGS.fajrVoice],
                  ['shortVoiceId', UI_STRINGS.shortVoice],
                ] as const
              ).map(([field, label]) => {
                const selectedId = settings.adhan[field];
                const isPlayingThis = previewingVoiceId === selectedId;
                return (
                  <div key={field} className="space-y-1.5 text-sm">
                    <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                      {label}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedId}
                        onChange={(e) =>
                          void onSaveSettings({ adhan: { ...settings.adhan, [field]: e.target.value } })
                        }
                        className={`flex-1 ${inputClass}`}
                      >
                        {voices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.nameEn} ({v.muezzin})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => toggleVoicePreview(selectedId)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
                          isPlayingThis ? primaryBtn : secondaryBtn
                        }`}
                      >
                        {isPlayingThis ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isPlayingThis ? UI_STRINGS.stop : UI_STRINGS.previewAudio}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Muezzins Directory (including Nasser Al-Qatami) */}
            <div className="pt-3 border-t border-current/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold">Muezzins &amp; Reciters (المؤذنون)</div>
                  <div className="text-xs opacity-60">
                    Includes Sheikh Nasser Al-Qatami, Alafasy, Makkah, Madinah, Al-Aqsa, and built-in offline voices.
                  </div>
                </div>
                {voiceCacheMessage && (
                  <span className="text-xs px-2.5 py-1 rounded-lg border border-current/15 opacity-80">
                    {voiceCacheMessage}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {voices
                  .filter((v) => v.mode === 'full')
                  .map((v) => {
                    const isPrimary = settings.adhan.voiceId === v.id;
                    const isFajr = settings.adhan.fajrVoiceId === v.id;
                    const isPreview = previewingVoiceId === v.id;
                    const isCaching = cachingVoiceId === v.id;

                    return (
                      <div
                        key={v.id}
                        className={`rounded-xl border p-3.5 space-y-2.5 ${
                          isPrimary || isFajr ? 'border-current/40 bg-current/[0.04]' : 'border-current/12'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">{v.muezzin}</div>
                            <div className="font-arabic text-xs opacity-75 truncate" dir="rtl">
                              {v.nameAr}
                            </div>
                            <div className="text-[11px] opacity-55 mt-0.5">
                              {v.origin ?? v.license} · {v.isCached ? 'Offline Ready' : 'Stream + Fallback'}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleVoicePreview(v.id)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                                isPreview ? primaryBtn : secondaryBtn
                              }`}
                            >
                              {isPreview ? (
                                <Square className="w-3 h-3 fill-current" />
                              ) : (
                                <Volume2 className="w-3 h-3" />
                              )}
                              <span>{isPreview ? 'Stop' : 'Test'}</span>
                            </button>

                            {!v.isCached && (v.archiveItem || v.remoteUrl) && (
                              <button
                                type="button"
                                disabled={isCaching}
                                onClick={() => void handleCacheVoice(v.id)}
                                className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${secondaryBtn}`}
                                title="Download & cache locally for offline prayer alerts"
                              >
                                {isCaching ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveSettings({ adhan: { ...settings.adhan, voiceId: v.id } })
                            }
                            className={`px-2.5 py-1 rounded-lg border font-semibold flex items-center gap-1 ${
                              isPrimary ? primaryBtn : secondaryBtn
                            }`}
                          >
                            {isPrimary && <Check className="w-3 h-3" />}
                            <span>Primary</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveSettings({ adhan: { ...settings.adhan, fajrVoiceId: v.id } })
                            }
                            className={`px-2.5 py-1 rounded-lg border font-semibold flex items-center gap-1 ${
                              isFajr ? primaryBtn : secondaryBtn
                            }`}
                          >
                            {isFajr && <Check className="w-3 h-3" />}
                            <span>Fajr</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Volume, Fade-in, Fade-out, Pre-Adhan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-current/10">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.volume}: {Math.round(settings.adhan.volume * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.adhan.volume}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhan: { ...settings.adhan, volume: Number(e.target.value) },
                    })
                  }
                  className={rangeClass}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.fadeIn}
                </span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={settings.adhan.fadeInSeconds}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhan: { ...settings.adhan, fadeInSeconds: Number(e.target.value) || 0 },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <div className="space-y-2 text-sm sm:col-span-2">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.preAdhanAlert}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PRE_ADHAN_PRESETS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() =>
                        void onSaveSettings({ adhan: { ...settings.adhan, preAdhanMinutes: min } })
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                        settings.adhan.preAdhanMinutes === min ? primaryBtn : secondaryBtn
                      }`}
                    >
                      {min === 0 ? 'Off' : `${min} min`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={45}
                    value={settings.adhan.preAdhanMinutes}
                    onChange={(e) =>
                      void onSaveSettings({
                        adhan: { ...settings.adhan, preAdhanMinutes: Number(e.target.value) || 0 },
                      })
                    }
                    className={`w-20 font-mono ${inputClass}`}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-current/10">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{UI_STRINGS.fadeOut}</span>
                <input
                  type="checkbox"
                  checked={settings.adhan.fadeOutEnabled}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhan: { ...settings.adhan, fadeOutEnabled: e.target.checked },
                    })
                  }
                  className={checkboxClass}
                />
              </label>

              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{UI_STRINGS.systemToastOnPrayer}</span>
                <input
                  type="checkbox"
                  checked={settings.adhan.systemToastOnPrayer}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhan: { ...settings.adhan, systemToastOnPrayer: e.target.checked },
                    })
                  }
                  className={checkboxClass}
                />
              </label>

              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{UI_STRINGS.iqamaCountdown}</span>
                <input
                  type="checkbox"
                  checked={settings.adhan.iqamaEnabled}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhan: { ...settings.adhan, iqamaEnabled: e.target.checked },
                    })
                  }
                  className={checkboxClass}
                />
              </label>
            </div>

            {/* Per-prayer Notification Modes & Iqama */}
            <div className="pt-3 border-t border-current/10 space-y-3">
              <div className="text-sm font-semibold">{UI_STRINGS.perPrayerModesTitle}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {OBLIGATORY.map((p) => {
                  const pMode = settings.adhan.prayerModes[p] ?? 'full';
                  return (
                    <div key={p} className="p-3 rounded-xl border border-current/12 space-y-2 text-xs">
                      <div className="font-bold text-sm">{PRAYER_LABELS[p]}</div>
                      <select
                        value={pMode}
                        onChange={(e) => {
                          const mode = e.target.value as PrayerNotificationMode;
                          void onSaveSettings({
                            adhan: {
                              ...settings.adhan,
                              prayerModes: { ...settings.adhan.prayerModes, [p]: mode },
                              enabledPrayers: {
                                ...settings.adhan.enabledPrayers,
                                [p]: mode !== 'silent',
                              },
                            },
                          });
                        }}
                        className={`w-full text-xs ${inputClass}`}
                      >
                        {Object.entries(NOTIFICATION_MODE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>

                      <label className="block space-y-1">
                        <span className="opacity-60 block">Iqama (min)</span>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          disabled={!settings.adhan.iqamaEnabled}
                          value={settings.adhan.iqamaMinutes[p]}
                          onChange={(e) =>
                            void onSaveSettings({
                              adhan: {
                                ...settings.adhan,
                                iqamaMinutes: {
                                  ...settings.adhan.iqamaMinutes,
                                  [p]: Number(e.target.value) || 0,
                                },
                              },
                            })
                          }
                          className={`w-full font-mono text-xs ${inputClass}`}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Drag-and-drop Custom Audio Importer */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDropAudio}
              className={`rounded-2xl border-2 border-dashed p-5 text-center space-y-2.5 transition ${
                dragActive
                  ? 'border-current bg-current/10'
                  : 'border-current/20 hover:border-current/40'
              }`}
            >
              <Upload className="w-6 h-6 mx-auto opacity-75" />
              <div className="text-xs opacity-75">{UI_STRINGS.importAudioHint}</div>
              <button
                onClick={async () => {
                  const imported = await window.adhanApi.importAudioDialog();
                  if (imported) {
                    await onSaveSettings({ adhan: { ...settings.adhan, voiceId: imported.id } });
                  }
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${primaryBtn}`}
              >
                {UI_STRINGS.importAudioBtn}
              </button>
            </div>

            {voices.some((v) => v.isCustom) && (
              <div className="space-y-1.5">
                {voices
                  .filter((v) => v.isCustom)
                  .map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl border border-current/12 text-xs"
                    >
                      <span className="font-medium">{v.nameEn}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => toggleVoicePreview(v.id)}
                          className="p-1.5 rounded-lg hover:bg-current/10"
                          title={UI_STRINGS.previewAudio}
                        >
                          {previewingVoiceId === v.id ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => void window.adhanApi.deleteCustomVoice(v.id)}
                          className="p-1.5 rounded-lg hover:bg-current/10 opacity-75 hover:opacity-100"
                          title="Delete custom audio"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {section === 'adhkar' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsAdhkar}</h3>

            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span className="font-semibold">{UI_STRINGS.adhkarEnabled}</span>
              <input
                type="checkbox"
                checked={settings.adhkar.enabled}
                onChange={(e) =>
                  void onSaveSettings({ adhkar: { ...settings.adhkar, enabled: e.target.checked } })
                }
                className={checkboxClass}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.adhkarInterval}
                </span>
                <select
                  value={settings.adhkar.intervalMinutes}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhkar: {
                        ...settings.adhkar,
                        intervalMinutes: Number(e.target.value) as 15 | 30 | 60 | 120,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  {[15, 30, 60, 120].map((m) => (
                    <option key={m} value={m}>
                      Every {m} {UI_STRINGS.minutesUnit}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.adhkarOrder}
                </span>
                <select
                  value={settings.adhkar.order}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhkar: {
                        ...settings.adhkar,
                        order: e.target.value as 'random' | 'sequential',
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="random">{UI_STRINGS.orderRandom}</option>
                  <option value="sequential">{UI_STRINGS.orderSequential}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.adhkarDuration}
                </span>
                <input
                  type="number"
                  min={8}
                  max={30}
                  value={settings.adhkar.displaySeconds}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhkar: { ...settings.adhkar, displaySeconds: Number(e.target.value) || 15 },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.aroundAdhanQuiet}
                </span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={settings.adhkar.aroundAdhanQuietMinutes}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhkar: {
                        ...settings.adhkar,
                        aroundAdhanQuietMinutes: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.sleepTime}
                </span>
                <input
                  type="time"
                  value={settings.adhkar.sleepTime}
                  onChange={(e) =>
                    void onSaveSettings({ adhkar: { ...settings.adhkar, sleepTime: e.target.value } })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.wakeupTime}
                </span>
                <input
                  type="time"
                  value={settings.adhkar.wakeupTime}
                  onChange={(e) =>
                    void onSaveSettings({ adhkar: { ...settings.adhkar, wakeupTime: e.target.value } })
                  }
                  className={`w-full font-mono ${inputClass}`}
                />
              </label>
            </div>

            <div className="pt-3 border-t border-current/10 space-y-3">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{UI_STRINGS.adhkarSound}</span>
                <input
                  type="checkbox"
                  checked={settings.adhkar.playSoftSound}
                  onChange={(e) =>
                    void onSaveSettings({
                      adhkar: { ...settings.adhkar, playSoftSound: e.target.checked },
                    })
                  }
                  className={checkboxClass}
                />
              </label>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.adhkar.quietHoursEnabled}
                    onChange={(e) =>
                      void onSaveSettings({
                        adhkar: { ...settings.adhkar, quietHoursEnabled: e.target.checked },
                      })
                    }
                    className={checkboxClass}
                  />
                  <span>{UI_STRINGS.quietHours}</span>
                </label>
                <input
                  type="time"
                  value={settings.adhkar.quietStart}
                  onChange={(e) =>
                    void onSaveSettings({ adhkar: { ...settings.adhkar, quietStart: e.target.value } })
                  }
                  className={`font-mono ${inputClass}`}
                />
                <span>to</span>
                <input
                  type="time"
                  value={settings.adhkar.quietEnd}
                  onChange={(e) =>
                    void onSaveSettings({ adhkar: { ...settings.adhkar, quietEnd: e.target.value } })
                  }
                  className={`font-mono ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {ADHKAR_CATS.map((cat) => (
                  <label
                    key={cat}
                    className="flex items-center justify-between px-3 py-2 rounded-xl border border-current/10 text-xs cursor-pointer"
                  >
                    <span>{ADHKAR_CATEGORY_LABELS[cat]}</span>
                    <input
                      type="checkbox"
                      checked={settings.adhkar.enabledCategories[cat]}
                      onChange={(e) =>
                        void onSaveSettings({
                          adhkar: {
                            ...settings.adhkar,
                            enabledCategories: {
                              ...settings.adhkar.enabledCategories,
                              [cat]: e.target.checked,
                            },
                          },
                        })
                      }
                      className={checkboxClass}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'notches' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsNotches}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                  {UI_STRINGS.monitorSelect}
                </span>
                <select
                  value={settings.notches.monitorId ?? ''}
                  onChange={(e) =>
                    void onSaveSettings({
                      notches: {
                        ...settings.notches,
                        monitorId: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="">Primary Display</option>
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.bounds.width}×{m.bounds.height})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2.5 pt-4">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{UI_STRINGS.adhanNotchEnable}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.adhanNotchEnabled}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: { ...settings.notches, adhanNotchEnabled: e.target.checked },
                      })
                    }
                    className={checkboxClass}
                  />
                </label>

                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{UI_STRINGS.hideOverFullscreen}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.hideOverFullscreen}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: { ...settings.notches, hideOverFullscreen: e.target.checked },
                      })
                    }
                    className={checkboxClass}
                  />
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-current/10 space-y-4">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span className="font-bold">{UI_STRINGS.floatingNotchToggle}</span>
                <input
                  type="checkbox"
                  checked={settings.notches.floating.enabled}
                  onChange={(e) =>
                    void onSaveSettings({
                      notches: {
                        ...settings.notches,
                        floating: {
                          ...settings.notches.floating,
                          enabled: e.target.checked,
                          hiddenUntilTimestamp: null,
                        },
                      },
                    })
                  }
                  className={checkboxClass}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-sm">
                  <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                    {UI_STRINGS.floatingMode}
                  </span>
                  <select
                    value={settings.notches.floating.mode}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            mode: e.target.value as 'attached' | 'floating',
                          },
                        },
                      })
                    }
                    className={`w-full ${inputClass}`}
                  >
                    <option value="attached">{UI_STRINGS.floatingAttached}</option>
                    <option value="floating">{UI_STRINGS.floatingFloating}</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                    {UI_STRINGS.floatingSize}
                  </span>
                  <select
                    value={settings.notches.floating.size}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            size: e.target.value as 'S' | 'M' | 'L',
                          },
                        },
                      })
                    }
                    className={`w-full ${inputClass}`}
                  >
                    <option value="S">Compact (S)</option>
                    <option value="M">Standard (M)</option>
                    <option value="L">Large (L)</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                    {UI_STRINGS.floatingOpacity}: {Math.round(settings.notches.floating.opacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.02}
                    value={settings.notches.floating.opacity}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            opacity: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className={rangeClass}
                  />
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-65 block text-xs uppercase tracking-wider font-semibold">
                    {UI_STRINGS.theme}
                  </span>
                  <select
                    value={settings.notches.floating.theme}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            theme: e.target.value as 'auto' | 'dark' | 'light',
                          },
                        },
                      })
                    }
                    className={`w-full ${inputClass}`}
                  >
                    <option value="auto">Auto (Follow App)</option>
                    <option value="dark">Monochrome Dark</option>
                    <option value="light">Monochrome Light</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2.5">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{UI_STRINGS.floatingSeconds}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.floating.showSeconds}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            showSeconds: e.target.checked,
                          },
                        },
                      })
                    }
                    className={checkboxClass}
                  />
                </label>

                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{UI_STRINGS.floatingLock}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.floating.clickThroughLock}
                    onChange={(e) =>
                      void onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            clickThroughLock: e.target.checked,
                          },
                        },
                      })
                    }
                    className={checkboxClass}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className={cardClass}>
            <h3 className="font-editorial font-bold text-xl">{UI_STRINGS.settingsAbout}</h3>

            <div className="flex items-center gap-4 py-2">
              <BrandMark size={56} inverted={!isDark} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-editorial font-bold text-xl">{UI_STRINGS.appName}</span>
                  <span dir="rtl" lang="ar" className="font-arabic text-base font-semibold opacity-70">
                    {UI_STRINGS.appNameAr}
                  </span>
                </div>
                <div className="text-xs font-mono opacity-60">v{appVersion}</div>
                <div className="text-xs opacity-70 mt-1 max-w-xl leading-relaxed">
                  {UI_STRINGS.aboutDescription}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-current/12 p-4 space-y-1">
                <div className="font-semibold opacity-55 text-[11px] uppercase tracking-wider">
                  {UI_STRINGS.developer}
                </div>
                <div className="font-bold text-base">{DEVELOPER_NAME}</div>
                <div className="text-xs opacity-60">MIT Open Source License</div>
              </div>

              <div className="rounded-xl border border-current/12 p-4 space-y-1">
                <div className="font-semibold opacity-55 text-[11px] uppercase tracking-wider">
                  Offline Cache & Diagnostics
                </div>
                <div className="font-mono text-sm font-bold">{scheduleCacheCount} Cached Months</div>
                <div className="text-xs opacity-60">
                  Local JSON persistence · {activeTimezone}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenDeveloper}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${primaryBtn}`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Developer Page ({DEVELOPER_NAME})</span>
              </button>
              <button
                type="button"
                onClick={() => void window.adhanApi.openExternal(GITHUB_URL)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${secondaryBtn}`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{UI_STRINGS.githubLink}</span>
              </button>
              <button
                type="button"
                onClick={() => void window.adhanApi.openExternal(`${GITHUB_URL}/adhan-dz/blob/main/CREDITS.md`)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${secondaryBtn}`}
              >
                {UI_STRINGS.creditsLink}
              </button>
            </div>

            <div className="pt-3 border-t border-current/10 space-y-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={onCheckForUpdates}
                  disabled={updaterState.phase === 'checking' || updaterState.phase === 'downloading'}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl disabled:opacity-50 text-xs font-semibold transition ${primaryBtn}`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      updaterState.phase === 'checking' || updaterState.phase === 'downloading'
                        ? 'animate-spin'
                        : ''
                    }`}
                  />
                  <span>{UI_STRINGS.checkForUpdates}</span>
                </button>

                {updaterState.phase === 'checking' && (
                  <span className="text-xs opacity-60">{UI_STRINGS.updateChecking}</span>
                )}
                {updaterState.phase === 'up_to_date' && (
                  <span className="text-xs font-medium">{UI_STRINGS.updateUpToDate}</span>
                )}
                {updaterState.phase === 'available' && (
                  <span className="text-xs font-semibold">
                    {UI_STRINGS.updateAvailable} — v{updaterState.version}
                  </span>
                )}
                {updaterState.phase === 'ready' && (
                  <span className="text-xs font-semibold">{UI_STRINGS.updateReady}</span>
                )}
                {updaterState.phase === 'error' && (
                  <span className="text-xs opacity-70">{UI_STRINGS.updateError}</span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-current/10 space-y-2">
              <div className="text-xs font-semibold opacity-55 uppercase tracking-wider">
                Alert & Notch Diagnostics
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void window.adhanApi.previewAdhanNotch()}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${primaryBtn}`}
                >
                  {UI_STRINGS.previewNotch}
                </button>
                <button
                  onClick={() => void window.adhanApi.simulateAdhanIn(10)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${secondaryBtn}`}
                >
                  {UI_STRINGS.simulateAdhan10s}
                </button>
                <button
                  onClick={() => void window.adhanApi.previewAdhkar()}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${secondaryBtn}`}
                >
                  {UI_STRINGS.previewAdhkar}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

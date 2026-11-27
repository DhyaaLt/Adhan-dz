import React, { useState } from 'react';
import {
  Bell,
  Calculator,
  ExternalLink,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEVELOPER_NAME_AR, DEVELOPER_NAME_LAT, GITHUB_URL } from '../../../shared/constants';
import { CALCULATION_PRESETS } from '../../../shared/defaults';
import { ADHKAR_CATEGORY_LABELS, PRAYER_LABELS, UI_STRINGS } from '../../../shared/i18n';
import type {
  AdhanPlayMode,
  AdhanVoice,
  AdhkarCategory,
  AppSettings,
  CalculationMethodId,
  City,
  Language,
  MonitorInfo,
  ObligatoryPrayerName,
  PrayerName,
  UpdaterState,
} from '../../../shared/types';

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
  voices: AdhanVoice[];
  monitors: MonitorInfo[];
  lang: Language;
  isDark: boolean;
  initialSection?: SettingsSection;
  appVersion?: string;
  updaterState?: UpdaterState;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenCityPicker: () => void;
  onCheckForUpdates?: () => void;
}

const ALL_PRAYERS: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const OBLIGATORY: ObligatoryPrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ADHKAR_CATS = Object.keys(ADHKAR_CATEGORY_LABELS) as AdhkarCategory[];

export const SettingsPage: React.FC<Props> = ({
  settings,
  activeCity,
  voices,
  monitors,
  lang,
  isDark,
  initialSection = 'general',
  appVersion = '1.0.0',
  updaterState = { phase: 'idle' },
  onSaveSettings,
  onOpenCityPicker,
  onCheckForUpdates,
}) => {
  const t = UI_STRINGS[lang];
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [dragActive, setDragActive] = useState(false);

  const cardClass = `rounded-2xl border p-5 space-y-4 ${
    isDark ? 'bg-[#0b1712] border-white/10' : 'bg-white border-slate-200'
  }`;

  const inputClass = `px-3 py-2 rounded-xl border outline-none text-sm ${
    isDark ? 'bg-black/30 border-white/15 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
  }`;

  const sections: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: t.settingsGeneral, icon: <Sliders className="w-4 h-4" /> },
    { id: 'location', label: t.settingsLocation, icon: <MapPin className="w-4 h-4" /> },
    { id: 'calculation', label: t.settingsCalculation, icon: <Calculator className="w-4 h-4" /> },
    { id: 'adhan', label: t.settingsAdhan, icon: <Bell className="w-4 h-4" /> },
    { id: 'adhkar', label: t.settingsAdhkar, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'notches', label: t.settingsNotches, icon: <Layers className="w-4 h-4" /> },
    { id: 'about', label: t.settingsAbout, icon: <Info className="w-4 h-4" /> },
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
                ? 'bg-emerald-600 text-white shadow'
                : isDark
                  ? 'hover:bg-white/5 text-zinc-300'
                  : 'hover:bg-slate-200/70 text-slate-700'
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
            <h3 className="font-bold text-lg">{t.settingsGeneral}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.language}</span>
                <select
                  value={settings.general.language}
                  onChange={(e) =>
                    onSaveSettings({
                      general: { ...settings.general, language: e.target.value as Language },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="ar">العربية</option>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.theme}</span>
                <select
                  value={settings.general.theme}
                  onChange={(e) =>
                    onSaveSettings({
                      general: {
                        ...settings.general,
                        theme: e.target.value as AppSettings['general']['theme'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="dark">{t.themeDark}</option>
                  <option value="light">{t.themeLight}</option>
                  <option value="system">{t.themeSystem}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.digits}</span>
                <select
                  value={settings.general.digitStyle}
                  onChange={(e) =>
                    onSaveSettings({
                      general: {
                        ...settings.general,
                        digitStyle: e.target.value as AppSettings['general']['digitStyle'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="western">{t.digitsWestern}</option>
                  <option value="arabic">{t.digitsArabic}</option>
                </select>
              </label>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-current/10">
              {(
                [
                  ['autoStart', t.autoStart],
                  ['startMinimized', t.startMinimized],
                  ['minimizeToTray', t.minimizeToTray],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 cursor-pointer text-sm">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.general[key]}
                    onChange={(e) =>
                      onSaveSettings({
                        general: { ...settings.general, [key]: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {section === 'location' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsLocation}</h3>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div>
                <div className="font-bold">
                  {settings.location.useCustomCoords
                    ? lang === 'ar'
                      ? settings.location.customNameAr
                      : settings.location.customNameLat
                    : `${lang === 'ar' ? activeCity.nameAr : activeCity.nameLat} (${activeCity.wilayaCode})`}
                </div>
                <div className="text-xs opacity-75 font-mono mt-1">
                  {settings.location.useCustomCoords
                    ? `${settings.location.customLat}, ${settings.location.customLng}`
                    : `${activeCity.lat}, ${activeCity.lng} • ${activeCity.timezone}`}
                </div>
              </div>
              <button
                onClick={onOpenCityPicker}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                {t.chooseCity}
              </button>
            </div>
          </div>
        )}

        {section === 'calculation' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsCalculation}</h3>

            <label className="space-y-1.5 text-sm block">
              <span className="opacity-75 block">{t.calculationMethod}</span>
              <select
                value={settings.calculation.method}
                onChange={(e) => {
                  const m = e.target.value as CalculationMethodId;
                  const preset = CALCULATION_PRESETS[m];
                  onSaveSettings({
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
                    {lang === 'ar' ? p.labelAr : lang === 'fr' ? p.labelFr : p.labelEn}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.fajrAngle}</span>
                <input
                  type="number"
                  step="0.5"
                  value={settings.calculation.fajrAngle}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        method: 'custom',
                        fajrAngle: Number(e.target.value) || 18,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.ishaAngle}</span>
                <input
                  type="number"
                  step="0.5"
                  value={settings.calculation.ishaAngle}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        method: 'custom',
                        ishaAngle: Number(e.target.value) || 17,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.asrMethod}</span>
                <select
                  value={settings.calculation.asrSchool}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        asrSchool: e.target.value as AppSettings['calculation']['asrSchool'],
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="standard">{t.asrStandard}</option>
                  <option value="hanafi">{t.asrHanafi}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.hijriAdjust}</span>
                <select
                  value={settings.calculation.hijriAdjustment}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        hijriAdjustment: Number(e.target.value),
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  {[-2, -1, 0, 1, 2].map((d) => (
                    <option key={d} value={d}>
                      {d > 0 ? `+${d}` : d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.imsakMinutes}</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={settings.calculation.imsakOffsetMinutes}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        imsakOffsetMinutes: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-sm pt-5 cursor-pointer">
                <span>{t.showOptionalTimes}</span>
                <input
                  type="checkbox"
                  checked={settings.calculation.showOptionalTimes}
                  onChange={(e) =>
                    onSaveSettings({
                      calculation: {
                        ...settings.calculation,
                        showOptionalTimes: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-current/10 space-y-2">
              <div className="text-sm font-semibold">{t.offsetsTitle}</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {ALL_PRAYERS.map((p) => (
                  <label key={p} className="text-xs space-y-1">
                    <span className="opacity-75 block">{PRAYER_LABELS[p][lang]}</span>
                    <input
                      type="number"
                      min={-30}
                      max={30}
                      value={settings.calculation.offsets[p]}
                      onChange={(e) =>
                        onSaveSettings({
                          calculation: {
                            ...settings.calculation,
                            offsets: {
                              ...settings.calculation.offsets,
                              [p]: Number(e.target.value) || 0,
                            },
                          },
                        })
                      }
                      className={`w-full ${inputClass}`}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'adhan' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsAdhan}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.adhanVoices}</span>
                <select
                  value={settings.adhan.voiceId}
                  onChange={(e) =>
                    onSaveSettings({ adhan: { ...settings.adhan, voiceId: e.target.value } })
                  }
                  className={`w-full ${inputClass}`}
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {lang === 'ar' ? v.nameAr : lang === 'fr' ? v.nameFr : v.nameEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.fajrVoice}</span>
                <select
                  value={settings.adhan.fajrVoiceId}
                  onChange={(e) =>
                    onSaveSettings({ adhan: { ...settings.adhan, fajrVoiceId: e.target.value } })
                  }
                  className={`w-full ${inputClass}`}
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {lang === 'ar' ? v.nameAr : lang === 'fr' ? v.nameFr : v.nameEn}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.adhanMode}</span>
                <select
                  value={settings.adhan.mode}
                  onChange={(e) =>
                    onSaveSettings({
                      adhan: { ...settings.adhan, mode: e.target.value as AdhanPlayMode },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="full">{t.modeFull}</option>
                  <option value="takbeer">{t.modeTakbeer}</option>
                  <option value="beep">{t.modeBeep}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">
                  {t.volume}: {Math.round(settings.adhan.volume * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.adhan.volume}
                  onChange={(e) =>
                    onSaveSettings({
                      adhan: { ...settings.adhan, volume: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-emerald-600"
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.fadeIn}</span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={settings.adhan.fadeInSeconds}
                  onChange={(e) =>
                    onSaveSettings({
                      adhan: { ...settings.adhan, fadeInSeconds: Number(e.target.value) || 0 },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.preAdhanAlert}</span>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={settings.adhan.preAdhanMinutes}
                  onChange={(e) =>
                    onSaveSettings({
                      adhan: { ...settings.adhan, preAdhanMinutes: Number(e.target.value) || 0 },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>
            </div>

            {/* Per-prayer Enable & Iqama Minutes */}
            <div className="pt-3 border-t border-current/10 space-y-2.5">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span className="font-semibold">{t.iqamaCountdown}</span>
                <input
                  type="checkbox"
                  checked={settings.adhan.iqamaEnabled}
                  onChange={(e) =>
                    onSaveSettings({
                      adhan: { ...settings.adhan, iqamaEnabled: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {OBLIGATORY.map((p) => (
                  <div
                    key={p}
                    className="p-2.5 rounded-xl border border-current/10 space-y-1.5 text-xs"
                  >
                    <label className="flex items-center justify-between cursor-pointer font-semibold">
                      <span>{PRAYER_LABELS[p][lang]}</span>
                      <input
                        type="checkbox"
                        checked={settings.adhan.enabledPrayers[p]}
                        onChange={(e) =>
                          onSaveSettings({
                            adhan: {
                              ...settings.adhan,
                              enabledPrayers: {
                                ...settings.adhan.enabledPrayers,
                                [p]: e.target.checked,
                              },
                            },
                          })
                        }
                        className="accent-emerald-600"
                      />
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      disabled={!settings.adhan.iqamaEnabled}
                      value={settings.adhan.iqamaMinutes[p]}
                      onChange={(e) =>
                        onSaveSettings({
                          adhan: {
                            ...settings.adhan,
                            iqamaMinutes: {
                              ...settings.adhan.iqamaMinutes,
                              [p]: Number(e.target.value) || 0,
                            },
                          },
                        })
                      }
                      className={`w-full ${inputClass}`}
                    />
                  </div>
                ))}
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
              className={`rounded-2xl border-2 border-dashed p-5 text-center space-y-2 transition ${
                dragActive
                  ? 'border-emerald-400 bg-emerald-500/15'
                  : 'border-current/20 hover:border-emerald-500/40'
              }`}
            >
              <Upload className="w-6 h-6 mx-auto text-emerald-500" />
              <div className="text-xs opacity-80">{t.importAudioHint}</div>
              <button
                onClick={async () => {
                  const imported = await window.adhanApi.importAudioDialog();
                  if (imported) {
                    await onSaveSettings({ adhan: { ...settings.adhan, voiceId: imported.id } });
                  }
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                {t.importAudioBtn}
              </button>
            </div>

            {voices.some((v) => v.isCustom) && (
              <div className="space-y-1.5">
                {voices
                  .filter((v) => v.isCustom)
                  .map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl border border-current/10 text-xs"
                    >
                      <span>{v.nameAr}</span>
                      <button
                        onClick={() => window.adhanApi.deleteCustomVoice(v.id)}
                        className="text-rose-400 hover:text-rose-300 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {section === 'adhkar' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsAdhkar}</h3>

            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span className="font-semibold">{t.adhkarEnabled}</span>
              <input
                type="checkbox"
                checked={settings.adhkar.enabled}
                onChange={(e) =>
                  onSaveSettings({ adhkar: { ...settings.adhkar, enabled: e.target.checked } })
                }
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.adhkarInterval}</span>
                <select
                  value={settings.adhkar.intervalMinutes}
                  onChange={(e) =>
                    onSaveSettings({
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
                      {m} {t.minutesUnit}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.adhkarOrder}</span>
                <select
                  value={settings.adhkar.order}
                  onChange={(e) =>
                    onSaveSettings({
                      adhkar: {
                        ...settings.adhkar,
                        order: e.target.value as 'random' | 'sequential',
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="random">{t.orderRandom}</option>
                  <option value="sequential">{t.orderSequential}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.adhkarDuration}</span>
                <input
                  type="number"
                  min={10}
                  max={20}
                  value={settings.adhkar.displaySeconds}
                  onChange={(e) =>
                    onSaveSettings({
                      adhkar: { ...settings.adhkar, displaySeconds: Number(e.target.value) || 15 },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.aroundAdhanQuiet}</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={settings.adhkar.aroundAdhanQuietMinutes}
                  onChange={(e) =>
                    onSaveSettings({
                      adhkar: {
                        ...settings.adhkar,
                        aroundAdhanQuietMinutes: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.sleepTime}</span>
                <input
                  type="time"
                  value={settings.adhkar.sleepTime}
                  onChange={(e) =>
                    onSaveSettings({ adhkar: { ...settings.adhkar, sleepTime: e.target.value } })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.wakeupTime}</span>
                <input
                  type="time"
                  value={settings.adhkar.wakeupTime}
                  onChange={(e) =>
                    onSaveSettings({ adhkar: { ...settings.adhkar, wakeupTime: e.target.value } })
                  }
                  className={`w-full ${inputClass}`}
                />
              </label>
            </div>

            <div className="pt-3 border-t border-current/10 space-y-2.5">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{t.adhkarSound}</span>
                <input
                  type="checkbox"
                  checked={settings.adhkar.playSoftSound}
                  onChange={(e) =>
                    onSaveSettings({
                      adhkar: { ...settings.adhkar, playSoftSound: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.adhkar.quietHoursEnabled}
                    onChange={(e) =>
                      onSaveSettings({
                        adhkar: { ...settings.adhkar, quietHoursEnabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>{t.quietHours}</span>
                </label>
                <input
                  type="time"
                  value={settings.adhkar.quietStart}
                  onChange={(e) =>
                    onSaveSettings({ adhkar: { ...settings.adhkar, quietStart: e.target.value } })
                  }
                  className={inputClass}
                />
                <span>→</span>
                <input
                  type="time"
                  value={settings.adhkar.quietEnd}
                  onChange={(e) =>
                    onSaveSettings({ adhkar: { ...settings.adhkar, quietEnd: e.target.value } })
                  }
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {ADHKAR_CATS.map((cat) => (
                  <label
                    key={cat}
                    className="flex items-center justify-between px-3 py-2 rounded-xl border border-current/10 text-xs cursor-pointer"
                  >
                    <span>{ADHKAR_CATEGORY_LABELS[cat][lang]}</span>
                    <input
                      type="checkbox"
                      checked={settings.adhkar.enabledCategories[cat]}
                      onChange={(e) =>
                        onSaveSettings({
                          adhkar: {
                            ...settings.adhkar,
                            enabledCategories: {
                              ...settings.adhkar.enabledCategories,
                              [cat]: e.target.checked,
                            },
                          },
                        })
                      }
                      className="accent-emerald-600"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'notches' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsNotches}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="opacity-75 block">{t.monitorSelect}</span>
                <select
                  value={settings.notches.monitorId ?? ''}
                  onChange={(e) =>
                    onSaveSettings({
                      notches: {
                        ...settings.notches,
                        monitorId: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  className={`w-full ${inputClass}`}
                >
                  <option value="">Primary Monitor</option>
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.bounds.width}×{m.bounds.height})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2.5 pt-4">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{t.adhanNotchEnable}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.adhanNotchEnabled}
                    onChange={(e) =>
                      onSaveSettings({
                        notches: { ...settings.notches, adhanNotchEnabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{t.hideOverFullscreen}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.hideOverFullscreen}
                    onChange={(e) =>
                      onSaveSettings({
                        notches: { ...settings.notches, hideOverFullscreen: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            {/* Floating Countdown Notch ("الشريط العائم") */}
            <div className="pt-4 border-t border-current/10 space-y-4">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span className="font-bold text-emerald-400">{t.floatingNotchToggle}</span>
                <input
                  type="checkbox"
                  checked={settings.notches.floating.enabled}
                  onChange={(e) =>
                    onSaveSettings({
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
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 text-sm">
                  <span className="opacity-75 block">{t.floatingMode}</span>
                  <select
                    value={settings.notches.floating.mode}
                    onChange={(e) =>
                      onSaveSettings({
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
                    <option value="attached">{t.floatingAttached}</option>
                    <option value="floating">{t.floatingFloating}</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-75 block">{t.floatingSize}</span>
                  <select
                    value={settings.notches.floating.size}
                    onChange={(e) =>
                      onSaveSettings({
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
                    <option value="S">S</option>
                    <option value="M">M</option>
                    <option value="L">L</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-75 block">
                    {t.floatingOpacity}: {Math.round(settings.notches.floating.opacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.02}
                    value={settings.notches.floating.opacity}
                    onChange={(e) =>
                      onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            opacity: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-full accent-emerald-600"
                  />
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="opacity-75 block">{t.theme}</span>
                  <select
                    value={settings.notches.floating.theme}
                    onChange={(e) =>
                      onSaveSettings({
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
                    <option value="auto">Auto</option>
                    <option value="dark">{t.themeDark}</option>
                    <option value="light">{t.themeLight}</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{t.floatingSeconds}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.floating.showSeconds}
                    onChange={(e) =>
                      onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            showSeconds: e.target.checked,
                          },
                        },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>{t.floatingLock}</span>
                  <input
                    type="checkbox"
                    checked={settings.notches.floating.clickThroughLock}
                    onChange={(e) =>
                      onSaveSettings({
                        notches: {
                          ...settings.notches,
                          floating: {
                            ...settings.notches.floating,
                            clickThroughLock: e.target.checked,
                          },
                        },
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className={cardClass}>
            <h3 className="font-bold text-lg">{t.settingsAbout}</h3>

            {/* App identity */}
            <div className="flex items-center gap-4 py-2">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-2xl text-white shadow-lg">
                ☪
              </div>
              <div>
                <div className="font-bold text-xl">{t.appName}</div>
                <div className="text-sm opacity-60">v{appVersion}</div>
                <div className="text-xs opacity-70 mt-0.5">{t.aboutDescription}</div>
              </div>
            </div>

            {/* Developer */}
            <div className="rounded-xl border border-current/10 p-4 space-y-1 text-sm">
              <div className="font-semibold opacity-60 text-xs uppercase tracking-wide mb-2">{t.developer}</div>
              <div className="font-bold text-base">{DEVELOPER_NAME_AR}</div>
              <div className="opacity-70">{DEVELOPER_NAME_LAT}</div>
            </div>

            {/* Links */}
            <div className="flex flex-wrap gap-2">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t.githubLink}
              </a>
              <a
                href={`${GITHUB_URL}/blob/main/CREDITS.md`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 hover:bg-current/10 text-xs font-semibold"
              >
                {t.creditsLink}
              </a>
            </div>

            {/* License */}
            <p className="text-xs opacity-55">
              MIT License · © 2026 {DEVELOPER_NAME_AR} ({DEVELOPER_NAME_LAT})
            </p>

            {/* Auto-update setting */}
            <div className="pt-3 border-t border-current/10 space-y-3">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>{t.autoUpdateEnabled}</span>
                <input
                  type="checkbox"
                  checked={settings.general.autoUpdateEnabled ?? true}
                  onChange={(e) =>
                    onSaveSettings({
                      general: { ...settings.general, autoUpdateEnabled: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              {/* Check for updates */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onCheckForUpdates?.()}
                  disabled={updaterState.phase === 'checking' || updaterState.phase === 'downloading'}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${updaterState.phase === 'checking' || updaterState.phase === 'downloading' ? 'animate-spin' : ''}`} />
                  {t.checkForUpdates}
                </button>

                {updaterState.phase === 'checking' && (
                  <span className="text-xs opacity-60">{t.updateChecking}</span>
                )}
                {updaterState.phase === 'up_to_date' && (
                  <span className="text-xs text-emerald-400">{t.updateUpToDate}</span>
                )}
                {updaterState.phase === 'available' && (
                  <span className="text-xs text-amber-400">{t.updateAvailable} — v{updaterState.version}</span>
                )}
                {updaterState.phase === 'ready' && (
                  <span className="text-xs text-emerald-400">{t.updateReady}</span>
                )}
                {updaterState.phase === 'error' && (
                  <span className="text-xs text-rose-400">{t.updateError}</span>
                )}
              </div>
            </div>

            {/* Developer tools */}
            <div className="pt-3 border-t border-current/10 space-y-2">
              <div className="text-xs font-semibold opacity-60">Dev Tools</div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => window.adhanApi.previewAdhanNotch()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  {t.previewNotch}
                </button>
                <button
                  onClick={() => window.adhanApi.simulateAdhanIn(10)}
                  className="px-3.5 py-2 rounded-xl border border-current/15 hover:bg-current/10 text-xs font-semibold"
                >
                  {t.simulateAdhan10s}
                </button>
                <button
                  onClick={() => window.adhanApi.previewAdhkar()}
                  className="px-3.5 py-2 rounded-xl border border-current/15 hover:bg-current/10 text-xs font-semibold"
                >
                  {t.previewAdhkar}
                </button>
              </div>
            </div>

            {/* Offline note */}
            <p className="text-xs opacity-50 leading-relaxed">{t.offlineNote}</p>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarHeart,
  Code2,
  Headphones,
  Home,
  MapPin,
  PanelTop,
  Pause,
  Play,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { DEVELOPER_NAME } from '../../shared/constants';
import { resolveDaytimePeriod } from '../../shared/daylight';
import { UI_STRINGS } from '../../shared/i18n';
import type {
  AdhanVoice,
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  MonitorInfo,
  QuranPlaybackPreferences,
  UpdaterState,
} from '../../shared/types';
import { BrandMark } from './components/BrandMark';
import { CityPickerModal } from './components/CityPickerModal';
import { UpdateCard, WhatsNewCard } from './components/UpdateOverlays';
import { useQuranAudio } from './hooks/useQuranAudio';
import { AdhkarPage } from './pages/AdhkarPage';
import { BooksPage } from './pages/BooksPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeveloperPage } from './pages/DeveloperPage';
import { IstighfarPage } from './pages/IstighfarPage';
import { OccasionsPage } from './pages/OccasionsPage';
import { QuranPage } from './pages/QuranPage';
import { SettingsPage } from './pages/SettingsPage';
import { TimetablePage } from './pages/TimetablePage';

type TabId =
  | 'dashboard'
  | 'quran'
  | 'books'
  | 'timetable'
  | 'occasions'
  | 'istighfar'
  | 'adhkar'
  | 'settings'
  | 'developer';

export const MainApp: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeCity, setActiveCity] = useState<City | null>(null);
  const [activeTimezone, setActiveTimezone] = useState<string>('Africa/Algiers');
  const [today, setToday] = useState<ComputedPrayerTimes | null>(null);
  const [countdown, setCountdown] = useState<CountdownState | null>(null);
  const [voices, setVoices] = useState<AdhanVoice[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [tab, setTab] = useState<TabId>('dashboard');
  const [settingsInitialSection, setSettingsInitialSection] = useState<'general' | 'notches' | 'about'>('general');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [appVersion, setAppVersion] = useState('2.0.0');
  const [scheduleCacheCount, setScheduleCacheCount] = useState(0);

  const [updaterState, setUpdaterState] = useState<UpdaterState>({ phase: 'idle' });
  const [updateCardDismissed, setUpdateCardDismissed] = useState(false);
  const [whatsNewVersion, setWhatsNewVersion] = useState<string | null>(null);

  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);

    window.adhanApi.getBootstrap().then((boot) => {
      setSettings(boot.settings);
      setActiveCity(boot.activeCity);
      setActiveTimezone(boot.activeTimezone);
      setToday(boot.today);
      setCountdown(boot.countdown);
      setVoices(boot.voices);
      setMonitors(boot.monitors);
      setAppVersion(boot.appVersion);
      setScheduleCacheCount(boot.scheduleCacheCount);
      if (boot.shouldShowWhatsNew) setWhatsNewVersion(boot.appVersion);
    });

    window.adhanApi.getUpdaterState().then(setUpdaterState).catch(() => {});

    const unsubTick = window.adhanApi.onStateTick((tick) => {
      setToday(tick.today);
      setCountdown(tick.countdown);
    });

    const unsubSettings = window.adhanApi.onSettingsChanged((payload) => {
      setSettings(payload.settings);
      setActiveCity(payload.activeCity);
      setActiveTimezone(payload.activeTimezone);
      setVoices(payload.voices);
    });

    const unsubNav = window.adhanApi.onNavigateTab((target) => {
      if (target === 'quran') {
        setTab('quran');
      } else if (target === 'settings:notches') {
        setSettingsInitialSection('notches');
        setTab('settings');
      } else if (target === 'settings:about') {
        setSettingsInitialSection('about');
        setTab('settings');
      } else if (target === 'settings') {
        setSettingsInitialSection('general');
        setTab('settings');
      }
    });

    const unsubUpdater = window.adhanApi.onUpdaterState((state) => {
      setUpdaterState(state);
      setUpdateCardDismissed(false);
    });

    const unsubWhatsNew = window.adhanApi.onWhatsNew((version) => {
      setWhatsNewVersion(version);
    });

    return () => {
      mq.removeEventListener('change', onChange);
      unsubTick();
      unsubSettings();
      unsubNav();
      unsubUpdater();
      unsubWhatsNew();
    };
  }, []);

  useEffect(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
  }, []);

  const handleSaveSettings = useCallback(async (patch: Partial<AppSettings>, silent = false) => {
    const updated = await window.adhanApi.updateSettings(patch);
    setSettings(updated);
    if (!silent) {
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1500);
    }
  }, []);

  const handleResetSettings = useCallback(async () => {
    const reset = await window.adhanApi.resetSettings();
    setSettings(reset);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1500);
  }, []);

  const persistQuranPrefs = useCallback(
    async (nextQuran: QuranPlaybackPreferences) => {
      await handleSaveSettings({ quran: nextQuran }, true);
    },
    [handleSaveSettings],
  );

  const quranAudio = useQuranAudio(settings, persistQuranPrefs);

  const isDark =
    settings?.general.theme === 'dark' ||
    (settings?.general.theme === 'system' && systemDark) ||
    !settings;

  const atmosphere = useMemo(
    () =>
      resolveDaytimePeriod(
        countdown ? new Date(countdown.nowIso) : new Date(),
        today,
        settings?.general.reactiveBackgroundPreview ?? 'auto',
      ),
    [countdown, settings?.general.reactiveBackgroundPreview, today],
  );

  if (!settings || !activeCity || !today || !countdown) {
    return (
      <div className="min-h-screen bg-[#050505] text-zinc-200 flex flex-col items-center justify-center gap-3">
        <BrandMark size={44} />
        <div className="text-xs uppercase tracking-[0.2em] text-zinc-400">
          Initializing Yusr...
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: UI_STRINGS.navDashboard, icon: <Home className="w-4 h-4" /> },
    { id: 'quran', label: UI_STRINGS.navQuran, icon: <Headphones className="w-4 h-4" /> },
    { id: 'books', label: UI_STRINGS.navBooks, icon: <BookMarked className="w-4 h-4" /> },
    { id: 'timetable', label: UI_STRINGS.navTimetable, icon: <Calendar className="w-4 h-4" /> },
    { id: 'occasions', label: UI_STRINGS.navOccasions, icon: <CalendarHeart className="w-4 h-4" /> },
    { id: 'istighfar', label: UI_STRINGS.navIstighfar, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'adhkar', label: UI_STRINGS.navAdhkar, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'settings', label: UI_STRINGS.navSettings, icon: <Settings className="w-4 h-4" /> },
    { id: 'developer', label: UI_STRINGS.navDeveloper, icon: <Code2 className="w-4 h-4" /> },
  ];

  const cityLabel = settings.location.useCustomCoords
    ? settings.location.customNameLat
    : activeCity.nameLat;

  const rootBackgroundStyle: React.CSSProperties | undefined = settings.general.reactiveBackground
    ? { background: isDark ? atmosphere.darkBackground : atmosphere.lightBackground }
    : undefined;

  return (
    <div
      style={rootBackgroundStyle}
      className={`relative min-h-screen flex flex-col transition-all duration-700 ${
        isDark ? 'bg-[#050505] text-zinc-100' : 'bg-[#f6f6f7] text-zinc-900'
      }`}
    >
      {settings.general.reactiveBackground && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0 transition-opacity duration-700"
        >
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[280px] rounded-full blur-3xl opacity-60"
            style={{ background: isDark ? atmosphere.darkAccentGlow : atmosphere.lightAccentGlow }}
          />
          {atmosphere.showStars && isDark && (
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'radial-gradient(1px 1px at 14% 18%, #fff, transparent), radial-gradient(1px 1px at 32% 11%, #fff, transparent), radial-gradient(1.5px 1.5px at 67% 15%, #fff, transparent), radial-gradient(1px 1px at 84% 24%, #fff, transparent), radial-gradient(1px 1px at 51% 8%, #fff, transparent)',
              }}
            />
          )}
        </div>
      )}

      {/* Monochrome Top Header */}
      <header
        className={`no-print sticky top-0 z-30 border-b backdrop-blur-xl ${
          isDark ? 'bg-[#050505]/85 border-white/10' : 'bg-white/85 border-black/10'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 shrink-0">
            <BrandMark size={36} inverted={!isDark} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-editorial font-bold text-base leading-tight tracking-tight">
                  {UI_STRINGS.appName}
                </span>
                <span
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-xs font-semibold opacity-65 leading-none"
                >
                  {UI_STRINGS.appNameAr}
                </span>
              </div>
              <div className="text-[11px] opacity-55 hidden xl:block">{UI_STRINGS.appSubtitle}</div>
            </div>
          </div>

          <nav className="flex items-center gap-0.5 overflow-x-auto">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  title={item.label}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${
                    active
                      ? isDark
                        ? 'bg-white text-black shadow-sm'
                        : 'bg-black text-white shadow-sm'
                      : isDark
                        ? 'text-zinc-400 hover:text-white hover:bg-white/8'
                        : 'text-zinc-600 hover:text-black hover:bg-black/5'
                  }`}
                >
                  {item.icon}
                  <span className="hidden xl:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {savedToast && (
              <span
                className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold ${
                  isDark
                    ? 'border-white/25 bg-white/10 text-white'
                    : 'border-black/20 bg-black/5 text-black'
                }`}
              >
                {UI_STRINGS.saved}
              </span>
            )}

            {/* Mini Quran Player Pill when playing away from Quran tab */}
            {tab !== 'quran' && quranAudio.status === 'playing' && (
              <div
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${
                  isDark ? 'border-white/20 bg-white/8 text-white' : 'border-black/20 bg-black/5 text-black'
                }`}
              >
                <button
                  onClick={quranAudio.togglePlayPause}
                  className="p-0.5 rounded hover:bg-current/10"
                  title="Pause Quran"
                >
                  <Pause className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setTab('quran')} className="font-medium max-w-[110px] truncate">
                  {quranAudio.surah.nameEn}
                </button>
              </div>
            )}

            {/* Compact Floating Notch Quick Toggle */}
            <button
              onClick={() =>
                void handleSaveSettings({
                  notches: {
                    ...settings.notches,
                    floating: {
                      ...settings.notches.floating,
                      enabled: !settings.notches.floating.enabled,
                      hiddenUntilTimestamp: null,
                    },
                  },
                })
              }
              title={settings.notches.floating.enabled ? UI_STRINGS.compactModeOn : UI_STRINGS.compactModeOff}
              className={`p-2 rounded-xl border transition ${
                settings.notches.floating.enabled
                  ? isDark
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-white border-black'
                  : isDark
                    ? 'border-white/15 text-zinc-400 hover:text-white hover:bg-white/8'
                    : 'border-black/15 text-zinc-600 hover:text-black hover:bg-black/5'
              }`}
            >
              <PanelTop className="w-4 h-4" />
            </button>

            {/* Quiet Mode Toggle */}
            <button
              onClick={() =>
                void handleSaveSettings({
                  general: { ...settings.general, quietMode: !settings.general.quietMode },
                })
              }
              title={settings.general.quietMode ? UI_STRINGS.quietModeOn : UI_STRINGS.quietModeOff}
              className={`p-2 rounded-xl border transition ${
                settings.general.quietMode
                  ? isDark
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-white border-black'
                  : isDark
                    ? 'border-white/15 text-zinc-400 hover:text-white hover:bg-white/8'
                    : 'border-black/15 text-zinc-600 hover:text-black hover:bg-black/5'
              }`}
            >
              {settings.general.quietMode ? (
                <BellOff className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            {/* Location Picker Button */}
            <button
              onClick={() => setCityPickerOpen(true)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                isDark
                  ? 'border-white/15 bg-white/[0.04] hover:bg-white/12 text-white'
                  : 'border-black/15 bg-black/[0.03] hover:bg-black/8 text-black'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 opacity-70" />
              <span className="max-w-[120px] truncate">{cityLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 flex-1 w-full">
        {tab === 'dashboard' && (
          <DashboardPage
            settings={settings}
            activeCity={activeCity}
            activeTimezone={activeTimezone}
            today={today}
            countdown={countdown}
            isDark={isDark}
            onOpenCityPicker={() => setCityPickerOpen(true)}
            onSaveSettings={(patch) => handleSaveSettings(patch)}
            onOpenQuran={() => setTab('quran')}
            onOpenOccasions={() => setTab('occasions')}
            onOpenIstighfar={() => setTab('istighfar')}
          />
        )}
        {tab === 'quran' && <QuranPage quran={quranAudio} isDark={isDark} />}
        {tab === 'books' && <BooksPage isDark={isDark} />}
        {tab === 'timetable' && (
          <TimetablePage
            settings={settings}
            activeCity={activeCity}
            activeTimezone={activeTimezone}
            isDark={isDark}
          />
        )}
        {tab === 'occasions' && (
          <OccasionsPage
            settings={settings}
            activeTimezone={activeTimezone}
            today={today}
            countdown={countdown}
            isDark={isDark}
          />
        )}
        {tab === 'istighfar' && <IstighfarPage isDark={isDark} />}
        {tab === 'adhkar' && <AdhkarPage settings={settings} isDark={isDark} />}
        {tab === 'settings' && (
          <SettingsPage
            settings={settings}
            activeCity={activeCity}
            activeTimezone={activeTimezone}
            voices={voices}
            monitors={monitors}
            isDark={isDark}
            initialSection={settingsInitialSection}
            appVersion={appVersion}
            scheduleCacheCount={scheduleCacheCount}
            updaterState={updaterState}
            onSaveSettings={(patch) => handleSaveSettings(patch)}
            onResetSettings={handleResetSettings}
            onOpenCityPicker={() => setCityPickerOpen(true)}
            onCheckForUpdates={() => void window.adhanApi.checkForUpdates()}
            onOpenDeveloper={() => setTab('developer')}
          />
        )}
        {tab === 'developer' && <DeveloperPage appVersion={appVersion} isDark={isDark} />}
      </main>

      {/* Persistent Bottom Mini Bar if paused/active outside Quran tab */}
      {tab !== 'quran' && quranAudio.status === 'paused' && quranAudio.currentTime > 3 && (
        <div className="no-print max-w-6xl mx-auto px-4 sm:px-6 pb-3 w-full">
          <div
            className={`rounded-xl border px-4 py-2 flex items-center justify-between gap-3 text-xs ${
              isDark ? 'bg-[#0b0b0d] border-white/10 text-zinc-300' : 'bg-white border-black/10 text-zinc-700'
            }`}
          >
            <div className="flex items-center gap-2.5 truncate">
              <Headphones className="w-3.5 h-3.5 opacity-70 shrink-0" />
              <span className="truncate">
                Resume Quran: <strong>{quranAudio.surah.nameEn}</strong> ({quranAudio.reciter.nameEn})
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={quranAudio.togglePlayPause}
                className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 ${
                  isDark ? 'bg-white text-black' : 'bg-black text-white'
                }`}
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Resume</span>
              </button>
              <button onClick={() => setTab('quran')} className="underline opacity-70 hover:opacity-100">
                Open Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer
        className={`relative z-10 no-print text-center py-3 text-[11px] opacity-55 border-t ${
          isDark ? 'border-white/8' : 'border-black/10'
        }`}
      >
        {UI_STRINGS.footerCredit}{' '}
        <button
          type="button"
          onClick={() => setTab('developer')}
          className="underline hover:opacity-85 cursor-pointer"
        >
          {DEVELOPER_NAME}
        </button>{' '}
        · v{appVersion}
      </footer>

      <CityPickerModal
        open={cityPickerOpen}
        onClose={() => setCityPickerOpen(false)}
        settings={settings}
        activeCity={activeCity}
        isDark={isDark}
        onSaveSettings={(patch) => handleSaveSettings(patch)}
      />

      {!updateCardDismissed && (
        <UpdateCard
          state={updaterState}
          isDark={isDark}
          onDismiss={() => setUpdateCardDismissed(true)}
        />
      )}

      {whatsNewVersion && (
        <WhatsNewCard
          version={whatsNewVersion}
          isDark={isDark}
          onDismiss={() => {
            window.adhanApi.dismissWhatsNew(whatsNewVersion).catch(() => {});
            setWhatsNewVersion(null);
          }}
        />
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { BookOpen, Calendar, Home, MapPin, Settings } from 'lucide-react';
import { DEVELOPER_NAME_AR, DEVELOPER_NAME_LAT, GITHUB_URL } from '../../shared/constants';
import { UI_STRINGS } from '../../shared/i18n';
import type {
  AdhanVoice,
  AppSettings,
  City,
  ComputedPrayerTimes,
  CountdownState,
  MonitorInfo,
  UpdaterState,
} from '../../shared/types';
import { CityPickerModal } from './components/CityPickerModal';
import { AdhkarPage } from './pages/AdhkarPage';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { TimetablePage } from './pages/TimetablePage';

type TabId = 'dashboard' | 'timetable' | 'adhkar' | 'settings';

/** Inline update card — RTL Arabic, deferred if notch is active */
const UpdateCard: React.FC<{
  state: UpdaterState;
  lang: string;
  isDark: boolean;
  onDismiss: () => void;
}> = ({ state, lang, isDark, onDismiss }) => {
  const t = UI_STRINGS[lang as 'ar' | 'fr' | 'en'];
  const isRtl = lang === 'ar';

  if (state.phase === 'idle' || state.phase === 'up_to_date' || state.phase === 'checking') {
    return null;
  }

  const bgColor = isDark ? 'bg-[#0d1f17] border-emerald-500/30' : 'bg-emerald-50 border-emerald-300';
  const textColor = isDark ? 'text-zinc-100' : 'text-slate-800';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed bottom-6 ${isRtl ? 'left-6' : 'right-6'} z-50 w-80 rounded-2xl border p-4 shadow-2xl ${bgColor} ${textColor}`}
    >
      {state.phase === 'available' && (
        <>
          <div className="font-bold text-emerald-400 text-sm mb-1">{t.updateAvailable}</div>
          <div className="text-xs opacity-75 mb-3">v{state.version}</div>
          {state.releaseNotes && (
            <div className="text-xs opacity-80 mb-3 leading-relaxed line-clamp-3"
              dangerouslySetInnerHTML={{ __html: String(state.releaseNotes).replace(/<[^>]+>/g, ' ').slice(0, 200) }}
            />
          )}
          <div className={`flex gap-2 ${isRtl ? 'flex-row-reverse' : ''}`}>
            <button
              onClick={() => window.adhanApi.downloadUpdate()}
              className="flex-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              {t.updateInstall}
            </button>
            <button
              onClick={onDismiss}
              className="px-3 py-1.5 rounded-xl border border-current/20 hover:bg-current/10 text-xs font-semibold"
            >
              {t.updateLater}
            </button>
          </div>
        </>
      )}

      {state.phase === 'downloading' && (
        <>
          <div className="font-bold text-emerald-400 text-sm mb-1">{t.updateDownloading}</div>
          <div className="w-full bg-current/10 rounded-full h-2 mt-2">
            <div
              className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${Math.round(state.percent)}%` }}
            />
          </div>
          <div className="text-xs opacity-60 mt-1">{Math.round(state.percent)}%</div>
        </>
      )}

      {state.phase === 'ready' && (
        <>
          <div className="font-bold text-emerald-400 text-sm mb-1">{t.updateReady}</div>
          <div className="text-xs opacity-75 mb-3">v{state.version}</div>
          <button
            onClick={() => window.adhanApi.quitAndInstall()}
            className="w-full px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            {t.updateInstall}
          </button>
        </>
      )}

      {state.phase === 'error' && (
        <>
          <div className="font-bold text-rose-400 text-sm mb-1">{t.updateError}</div>
          <div className="text-xs opacity-60 mb-2 line-clamp-2">{state.message}</div>
          <button
            onClick={onDismiss}
            className="text-xs opacity-60 hover:opacity-100"
          >
            {t.updateLater}
          </button>
        </>
      )}
    </div>
  );
};

/** "What's new" card shown once after an update */
const WhatsNewCard: React.FC<{
  version: string;
  lang: string;
  isDark: boolean;
  onDismiss: () => void;
}> = ({ version, lang, isDark, onDismiss }) => {
  const t = UI_STRINGS[lang as 'ar' | 'fr' | 'en'];
  const isRtl = lang === 'ar';

  const bg = isDark ? 'bg-[#0d1f17] border-emerald-500/30' : 'bg-emerald-50 border-emerald-300';
  const textColor = isDark ? 'text-zinc-100' : 'text-slate-800';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm`}
    >
      <div className={`w-96 rounded-2xl border p-6 shadow-2xl ${bg} ${textColor}`}>
        <div className="font-bold text-lg text-emerald-400 mb-1">{t.whatsNewTitle}</div>
        <div className="text-xs opacity-60 mb-4">v{version}</div>
        <div className="text-sm opacity-80 leading-relaxed mb-5">
          {/* Release notes are shown in CHANGELOG.md; link to About */}
          {lang === 'ar'
            ? `تم تحديث التطبيق إلى الإصدار ${version}. راجع قائمة التغييرات للاطلاع على التفاصيل.`
            : lang === 'fr'
            ? `L'application a été mise à jour vers la version ${version}.`
            : `The app has been updated to version ${version}. See Settings > About for details.`}
        </div>
        <button
          onClick={onDismiss}
          className="w-full px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
        >
          {t.whatsNewDismiss}
        </button>
      </div>
    </div>
  );
};

export const MainApp: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeCity, setActiveCity] = useState<City | null>(null);
  const [today, setToday] = useState<ComputedPrayerTimes | null>(null);
  const [countdown, setCountdown] = useState<CountdownState | null>(null);
  const [voices, setVoices] = useState<AdhanVoice[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [tab, setTab] = useState<TabId>('dashboard');
  const [settingsInitialSection, setSettingsInitialSection] = useState<'general' | 'notches' | 'about'>('general');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [appVersion, setAppVersion] = useState('1.0.0');

  // Updater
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
      setToday(boot.today);
      setCountdown(boot.countdown);
      setVoices(boot.voices);
      setMonitors(boot.monitors);
      if (boot.appVersion) setAppVersion(boot.appVersion);
      if (boot.shouldShowWhatsNew) setWhatsNewVersion(boot.appVersion);
    });

    // Initial updater state
    window.adhanApi.getUpdaterState().then(setUpdaterState).catch(() => {});

    const unsubTick = window.adhanApi.onStateTick((tick) => {
      setToday(tick.today);
      setCountdown(tick.countdown);
    });

    const unsubSettings = window.adhanApi.onSettingsChanged((payload) => {
      setSettings(payload.settings);
      setActiveCity(payload.activeCity);
      setVoices(payload.voices);
    });

    const unsubNav = window.adhanApi.onNavigateTab((target) => {
      if (target === 'settings:notches') {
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
      setUpdateCardDismissed(false); // new state = show again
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

  const lang = settings?.general.language ?? 'ar';
  const isRtl = lang === 'ar';
  const isDark =
    settings?.general.theme === 'dark' ||
    (settings?.general.theme === 'system' && systemDark);

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [isRtl, lang]);

  if (!settings || !activeCity || !today || !countdown) {
    return (
      <div className="min-h-screen bg-[#07110d] text-emerald-200 flex items-center justify-center text-sm">
        Loading Adhan DZ...
      </div>
    );
  }

  const t = UI_STRINGS[lang];

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    const updated = await window.adhanApi.updateSettings(patch);
    setSettings(updated);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t.navDashboard, icon: <Home className="w-4 h-4" /> },
    { id: 'timetable', label: t.navTimetable, icon: <Calendar className="w-4 h-4" /> },
    { id: 'adhkar', label: t.navAdhkar, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
  ];

  const cityLabel = settings.location.useCustomCoords
    ? lang === 'ar'
      ? settings.location.customNameAr
      : settings.location.customNameLat
    : lang === 'ar'
      ? activeCity.nameAr
      : activeCity.nameLat;

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        isDark ? 'bg-[#07110d] text-zinc-100' : 'bg-[#f4f7f5] text-slate-900'
      }`}
    >
      {/* Top Header */}
      <header
        className={`no-print sticky top-0 z-30 border-b backdrop-blur-xl ${
          isDark ? 'bg-[#07110d]/85 border-white/10' : 'bg-white/85 border-slate-200'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-white font-bold shadow">
              ☪
            </div>
            <div>
              <div className="font-bold text-base leading-tight">{t.appName}</div>
              <div className="text-[11px] opacity-65 hidden sm:block">{t.appSubtitle}</div>
            </div>
          </div>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition ${
                  tab === item.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : isDark
                      ? 'text-zinc-300 hover:bg-white/10'
                      : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {item.icon}
                <span className="hidden md:inline">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {savedToast && (
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 font-semibold">
                {t.saved}
              </span>
            )}
            <button
              onClick={() => setCityPickerOpen(true)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                isDark
                  ? 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
                  : 'border-emerald-700/25 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{cityLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex-1 w-full">
        {tab === 'dashboard' && (
          <DashboardPage
            settings={settings}
            activeCity={activeCity}
            today={today}
            countdown={countdown}
            lang={lang}
            isDark={isDark}
            onOpenCityPicker={() => setCityPickerOpen(true)}
          />
        )}
        {tab === 'timetable' && (
          <TimetablePage settings={settings} activeCity={activeCity} lang={lang} isDark={isDark} />
        )}
        {tab === 'adhkar' && <AdhkarPage settings={settings} lang={lang} isDark={isDark} />}
        {tab === 'settings' && (
          <SettingsPage
            settings={settings}
            activeCity={activeCity}
            voices={voices}
            monitors={monitors}
            lang={lang}
            isDark={isDark}
            initialSection={settingsInitialSection}
            appVersion={appVersion}
            updaterState={updaterState}
            onSaveSettings={handleSaveSettings}
            onOpenCityPicker={() => setCityPickerOpen(true)}
            onCheckForUpdates={() => window.adhanApi.checkForUpdates()}
          />
        )}
      </main>

      {/* Footer */}
      <footer
        className={`text-center py-3 text-[11px] opacity-50 border-t ${
          isDark ? 'border-white/5' : 'border-slate-200'
        }`}
      >
        {t.footerCredit}{' '}
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
          className="underline hover:opacity-80"
        >
          {DEVELOPER_NAME_AR} ({DEVELOPER_NAME_LAT})
        </a>{' '}
        · v{appVersion}
      </footer>

      <CityPickerModal
        open={cityPickerOpen}
        onClose={() => setCityPickerOpen(false)}
        settings={settings}
        activeCity={activeCity}
        lang={lang}
        isDark={isDark}
        onSaveSettings={handleSaveSettings}
      />

      {/* Update notification card */}
      {!updateCardDismissed && (
        <UpdateCard
          state={updaterState}
          lang={lang}
          isDark={isDark}
          onDismiss={() => setUpdateCardDismissed(true)}
        />
      )}

      {/* What's new after update */}
      {whatsNewVersion && (
        <WhatsNewCard
          version={whatsNewVersion}
          lang={lang}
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

import React, { useEffect, useState } from 'react';
import { MapPin, Navigation, Search, X, Compass } from 'lucide-react';
import { UI_STRINGS } from '../../../shared/i18n';
import type { AppSettings, City, Language } from '../../../shared/types';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  activeCity: City;
  lang: Language;
  isDark: boolean;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const CityPickerModal: React.FC<Props> = ({
  open,
  onClose,
  settings,
  activeCity,
  lang,
  isDark,
  onSaveSettings,
}) => {
  const t = UI_STRINGS[lang];
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(settings.location.useCustomCoords);
  const [latInput, setLatInput] = useState(String(settings.location.customLat ?? activeCity.lat));
  const [lngInput, setLngInput] = useState(String(settings.location.customLng ?? activeCity.lng));
  const [customLabel, setCustomLabel] = useState(
    lang === 'ar' ? settings.location.customNameAr : settings.location.customNameLat,
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    window.adhanApi.searchCities(query, 60).then((rows) => {
      if (active) setResults(rows);
    });
    return () => {
      active = false;
    };
  }, [open, query]);

  if (!open) return null;

  const handleSelectCity = async (city: City) => {
    await onSaveSettings({
      location: {
        ...settings.location,
        cityId: city.id,
        useCustomCoords: false,
      },
    });
    onClose();
  };

  const handleDetect = async () => {
    setDetecting(true);
    setGeoNotice(null);
    try {
      const res = await window.adhanApi.detectMyCity();
      if (res.city) {
        await onSaveSettings({
          location: {
            ...settings.location,
            cityId: res.city.id,
            useCustomCoords: false,
          },
        });
        setGeoNotice(
          res.ok
            ? `${lang === 'ar' ? res.city.nameAr : res.city.nameLat} (${res.city.wilayaCode})`
            : res.error ?? null,
        );
        if (res.ok) onClose();
      }
    } finally {
      setDetecting(false);
    }
  };

  const handleApplyCoords = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return;
    }
    await onSaveSettings({
      location: {
        ...settings.location,
        useCustomCoords: true,
        customLat: lat,
        customLng: lng,
        customNameAr: customLabel || 'موقع مخصص',
        customNameLat: customLabel || 'Custom Location',
      },
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-[#0b1813] border-emerald-500/25 text-zinc-100'
            : 'bg-white border-emerald-700/20 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-current/10">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-lg">{t.chooseCity}</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={handleDetect}
              disabled={detecting}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2 transition disabled:opacity-60"
            >
              <Navigation className="w-4 h-4" />
              <span>{detecting ? t.detecting : t.detectMyCity}</span>
            </button>

            <button
              onClick={() => setManualMode((v) => !v)}
              className={`px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-2 transition ${
                isDark ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-100'
              }`}
            >
              <Compass className="w-4 h-4 text-emerald-500" />
              <span>{manualMode ? t.useCityList : t.manualCoords}</span>
            </button>
          </div>

          {geoNotice && (
            <div className="text-xs px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              {geoNotice}
            </div>
          )}

          {manualMode ? (
            <form onSubmit={handleApplyCoords} className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="opacity-75">{t.latitude}</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-current/15 bg-transparent"
                    required
                  />
                </label>
                <label className="block text-sm">
                  <span className="opacity-75">{t.longitude}</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-current/15 bg-transparent"
                    required
                  />
                </label>
              </div>
              <label className="block text-sm">
                <span className="opacity-75">{t.chooseCity}</span>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-current/15 bg-transparent"
                />
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm"
              >
                {t.applyCoords}
              </button>
            </form>
          ) : (
            <>
              <div className="relative">
                <Search className="w-4 h-4 absolute top-3.5 start-3.5 opacity-50" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchCityPlaceholder}
                  autoFocus
                  className={`w-full ps-10 pe-4 py-2.5 rounded-xl border outline-none transition ${
                    isDark
                      ? 'bg-black/30 border-white/15 focus:border-emerald-400'
                      : 'bg-slate-50 border-slate-300 focus:border-emerald-600'
                  }`}
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-current/10 rounded-xl border border-current/10">
                {results.map((city) => {
                  const selected = !settings.location.useCustomCoords && city.id === activeCity.id;
                  return (
                    <button
                      key={city.id}
                      onClick={() => handleSelectCity(city)}
                      className={`w-full text-start px-4 py-2.5 flex items-center justify-between transition ${
                        selected
                          ? 'bg-emerald-500/20'
                          : isDark
                            ? 'hover:bg-white/5'
                            : 'hover:bg-emerald-50'
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-sm flex items-center gap-2">
                          <span>{lang === 'ar' ? city.nameAr : city.nameLat}</span>
                          <span className="text-xs opacity-60">
                            ({lang === 'ar' ? city.nameLat : city.nameAr})
                          </span>
                          {city.isCapital && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                              {city.wilayaCode}
                            </span>
                          )}
                        </div>
                        <div className="text-xs opacity-65">
                          {t.wilaya} {city.wilayaCode}: {lang === 'ar' ? city.wilayaAr : city.wilayaLat}
                        </div>
                      </div>
                      <span className="text-xs font-mono opacity-50">
                        {city.lat.toFixed(2)}, {city.lng.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

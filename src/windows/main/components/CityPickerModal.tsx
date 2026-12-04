import React, { useEffect, useState } from 'react';
import { Compass, Globe2, MapPin, Navigation, Search, X } from 'lucide-react';
import { COMMON_TIMEZONES } from '../../../shared/defaults';
import { UI_STRINGS } from '../../../shared/i18n';
import type { AppSettings, City } from '../../../shared/types';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  activeCity: City;
  isDark: boolean;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const REGIONS = [
  { id: 'all', label: 'All Regions' },
  { id: 'Algeria', label: 'Algeria (58 Wilayas)' },
  { id: 'Maghreb', label: 'Maghreb' },
  { id: 'Middle East', label: 'Middle East' },
  { id: 'Europe', label: 'Europe' },
  { id: 'North America', label: 'North America' },
  { id: 'Asia', label: 'Asia' },
  { id: 'Africa', label: 'Africa' },
  { id: 'Oceania', label: 'Oceania' },
  { id: 'South America', label: 'South America' },
];

export const CityPickerModal: React.FC<Props> = ({
  open,
  onClose,
  settings,
  activeCity,
  isDark,
  onSaveSettings,
}) => {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('all');
  const [results, setResults] = useState<City[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [geoNotice, setGeoNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [manualMode, setManualMode] = useState(settings.location.useCustomCoords);
  const [latInput, setLatInput] = useState(String(settings.location.customLat ?? activeCity.lat));
  const [lngInput, setLngInput] = useState(String(settings.location.customLng ?? activeCity.lng));
  const [customLabel, setCustomLabel] = useState(settings.location.customNameLat);
  const [customTimezone, setCustomTimezone] = useState(
    settings.location.customTimezone || activeCity.timezone,
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    window.adhanApi.searchCities(query, 80, regionFilter).then((rows) => {
      if (active) setResults(rows);
    });
    return () => {
      active = false;
    };
  }, [open, query, regionFilter]);

  if (!open) return null;

  const handleSelectCity = async (city: City) => {
    await onSaveSettings({
      location: {
        ...settings.location,
        mode: 'manual',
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
      if (res.ok && res.city) {
        await onSaveSettings({
          location: {
            ...settings.location,
            mode: 'auto',
            cityId: res.city.id,
            useCustomCoords: false,
          },
        });
        const label = res.detectedLabel
          ? `Detected ${res.detectedLabel}${res.detectedCountry ? `, ${res.detectedCountry}` : ''} → ${res.city.nameLat}`
          : `Detected ${res.city.nameLat}`;
        setGeoNotice({ ok: true, text: label });
        setTimeout(() => onClose(), 550);
      } else {
        setGeoNotice({
          ok: false,
          text: res.error ?? 'Location detection unavailable while offline.',
        });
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
      setGeoNotice({ ok: false, text: 'Enter valid latitude (-90..90) and longitude (-180..180).' });
      return;
    }
    await onSaveSettings({
      location: {
        ...settings.location,
        mode: 'manual',
        useCustomCoords: true,
        customLat: lat,
        customLng: lng,
        customNameLat: customLabel.trim() || 'Custom Location',
        customTimezone: customTimezone || 'UTC',
      },
    });
    onClose();
  };

  const modalSurface = isDark
    ? 'bg-[#09090b] border-white/15 text-zinc-100'
    : 'bg-white border-black/15 text-zinc-900';

  const inputSurface = isDark
    ? 'bg-black border-white/15 text-white focus:border-white/40 placeholder:text-zinc-500'
    : 'bg-zinc-50 border-black/15 text-zinc-900 focus:border-black placeholder:text-zinc-400';

  const primaryBtn = isDark
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-black text-white hover:bg-zinc-800';

  const secondaryBtn = isDark
    ? 'border-white/15 hover:bg-white/10 text-zinc-200'
    : 'border-black/15 hover:bg-black/5 text-zinc-800';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden ${modalSurface}`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-current/10">
          <div className="flex items-center gap-2.5">
            <Globe2 className="w-5 h-5 opacity-80" />
            <div>
              <h3 className="font-bold text-base leading-tight">{UI_STRINGS.chooseCity}</h3>
              <p className="text-[11px] opacity-55">
                Global cities & all 58 Algerian wilayas with local timezone resolution
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-current/10 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={handleDetect}
              disabled={detecting}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition disabled:opacity-60 ${primaryBtn}`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{detecting ? UI_STRINGS.detecting : UI_STRINGS.detectMyCity}</span>
            </button>

            <button
              onClick={() => setManualMode((v) => !v)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition ${secondaryBtn}`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{manualMode ? UI_STRINGS.useCityList : UI_STRINGS.manualCoords}</span>
            </button>
          </div>

          {geoNotice && (
            <div
              className={`text-xs px-3 py-2 rounded-xl border ${
                geoNotice.ok
                  ? isDark
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'bg-black/5 border-black/20 text-black'
                  : isDark
                    ? 'bg-zinc-900 border-white/15 text-zinc-300'
                    : 'bg-zinc-100 border-black/15 text-zinc-700'
              }`}
            >
              {geoNotice.text}
            </div>
          )}

          {manualMode ? (
            <form onSubmit={handleApplyCoords} className="space-y-3.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs space-y-1">
                  <span className="opacity-65 uppercase tracking-wider font-semibold">{UI_STRINGS.latitude}</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border outline-none font-mono text-sm ${inputSurface}`}
                    required
                  />
                </label>
                <label className="block text-xs space-y-1">
                  <span className="opacity-65 uppercase tracking-wider font-semibold">{UI_STRINGS.longitude}</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border outline-none font-mono text-sm ${inputSurface}`}
                    required
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs space-y-1">
                  <span className="opacity-65 uppercase tracking-wider font-semibold">{UI_STRINGS.locationLabel}</span>
                  <input
                    type="text"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="My Custom City"
                    className={`w-full px-3 py-2 rounded-xl border outline-none text-sm ${inputSurface}`}
                  />
                </label>
                <label className="block text-xs space-y-1">
                  <span className="opacity-65 uppercase tracking-wider font-semibold">{UI_STRINGS.timezone}</span>
                  <select
                    value={customTimezone}
                    onChange={(e) => setCustomTimezone(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border outline-none text-sm ${inputSurface}`}
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button type="submit" className={`px-4 py-2 rounded-xl font-semibold text-xs transition ${primaryBtn}`}>
                {UI_STRINGS.applyCoords}
              </button>
            </form>
          ) : (
            <>
              <div className="relative">
                <Search className="w-4 h-4 absolute top-3 left-3.5 opacity-45" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={UI_STRINGS.searchCityPlaceholder}
                  autoFocus
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border outline-none text-sm transition ${inputSurface}`}
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REGIONS.map((reg) => {
                  const active = regionFilter === reg.id;
                  return (
                    <button
                      key={reg.id}
                      onClick={() => setRegionFilter(reg.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition border ${
                        active
                          ? isDark
                            ? 'bg-white text-black border-white'
                            : 'bg-black text-white border-black'
                          : isDark
                            ? 'border-white/10 text-zinc-400 hover:text-white hover:border-white/25'
                            : 'border-black/10 text-zinc-600 hover:text-black hover:border-black/25'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-current/10 rounded-xl border border-current/10">
                {results.length === 0 ? (
                  <div className="py-10 text-center text-xs opacity-50">
                    No matching cities found. Try another name or use Manual Coordinates.
                  </div>
                ) : (
                  results.map((city) => {
                    const selected = !settings.location.useCustomCoords && city.id === activeCity.id;
                    const subtitle = city.isGlobal
                      ? `${city.country ?? city.wilayaLat} · ${city.timezone}`
                      : `Wilaya ${city.wilayaCode}: ${city.wilayaLat} · Algeria`;

                    return (
                      <button
                        key={city.id}
                        onClick={() => handleSelectCity(city)}
                        className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition ${
                          selected
                            ? isDark
                              ? 'bg-white/12'
                              : 'bg-black/8'
                            : isDark
                              ? 'hover:bg-white/5'
                              : 'hover:bg-black/4'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm flex items-center gap-2 truncate">
                            <MapPin className="w-3.5 h-3.5 opacity-50 shrink-0" />
                            <span>{city.nameLat}</span>
                            <span className="font-sacred text-xs opacity-55 font-normal">{city.nameAr}</span>
                            {city.isCapital && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-current/20 opacity-75">
                                {city.wilayaCode}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] opacity-55 pl-5 truncate">{subtitle}</div>
                        </div>
                        <span className="text-[11px] font-mono opacity-45 shrink-0">
                          {city.lat.toFixed(2)}, {city.lng.toFixed(2)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

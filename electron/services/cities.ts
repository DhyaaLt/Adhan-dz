import fs from 'node:fs';
import { DEFAULT_CITY } from '../../src/shared/defaults';
import { buildCityIndex, findNearestCity, searchCities, type IndexedCity } from '../../src/shared/search';
import type { AppSettings, City } from '../../src/shared/types';

export class CityDirectoryService {
  private cities: City[] = [];
  private index: IndexedCity[] = [];

  load(dzCitiesPath: string, globalCitiesPath?: string): void {
    const dzRaw = JSON.parse(fs.readFileSync(dzCitiesPath, 'utf8')) as City[];
    const dzCities: City[] = dzRaw.map((c) => ({
      ...c,
      country: c.country ?? 'Algeria',
      countryCode: c.countryCode ?? 'DZ',
      region: c.region ?? 'Algeria',
      isGlobal: false,
    }));

    let globalCities: City[] = [];
    if (globalCitiesPath && fs.existsSync(globalCitiesPath)) {
      try {
        const rawGlobal = JSON.parse(fs.readFileSync(globalCitiesPath, 'utf8')) as City[];
        globalCities = rawGlobal.map((c) => ({
          ...c,
          isGlobal: true,
        }));
      } catch {
        globalCities = [];
      }
    }

    this.cities = [...dzCities, ...globalCities];
    this.index = buildCityIndex(this.cities);
  }

  getAll(): City[] {
    return this.cities;
  }

  getById(id: string): City | null {
    return this.cities.find((c) => c.id === id) ?? null;
  }

  getActiveCity(settings: AppSettings): City {
    return this.getById(settings.location.cityId) ?? this.cities[0] ?? DEFAULT_CITY;
  }

  getCityDisplayName(settings: AppSettings, city: City): string {
    if (settings.location.useCustomCoords) {
      return settings.location.customNameLat.trim() || 'Custom Location';
    }
    return city.nameLat;
  }

  search(query: string, limit = 60, regionFilter = 'all'): City[] {
    return searchCities(this.index, query, limit, regionFilter);
  }

  findNearest(lat: number, lng: number): City | null {
    return findNearestCity(this.cities, lat, lng);
  }
}

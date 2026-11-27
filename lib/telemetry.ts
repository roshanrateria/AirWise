import { CITY_PRESETS } from './cities';
import type { AirQualityTelemetry, HourlyAirPoint } from './types';

export interface CitySearchResult {
  id: string;
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
}

/**
 * Formats an ISO-8601 local timestamp (e.g. "2026-11-27T14:00") as a 12-hour label ("2 PM").
 */
export function formatHourLabel(isoTime: string): string {
  const match = /T(\d{2}):/.exec(isoTime);
  if (!match) return isoTime;
  const hour24 = Number.parseInt(match[1], 10);
  if (!Number.isFinite(hour24) || hour24 < 0 || hour24 > 23) return isoTime;
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12} ${suffix}`;
}

/**
 * Validates a city search query string (2..80 characters after trimming).
 */
export function validateSearchQuery(rawQuery: string | null): string | null {
  if (rawQuery === null) return null;
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return null;
  return trimmed;
}

/**
 * Parses and validates geographic coordinates within WGS84 bounds.
 */
export function validateCoordinates(
  latRaw: string | null,
  lonRaw: string | null
): { lat: number; lon: number } | null {
  const lat = Number.parseFloat(latRaw ?? '');
  const lon = Number.parseFloat(lonRaw ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

/**
 * Normalizes raw Open-Meteo geocoding API responses into clean city options.
 */
export function normalizeGeocodingResults(raw: unknown): CitySearchResult[] {
  if (!raw || typeof raw !== 'object') return [];
  const results = (raw as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];

  return results
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .filter(
      (item) =>
        typeof item.name === 'string' &&
        typeof item.latitude === 'number' &&
        Number.isFinite(item.latitude) &&
        typeof item.longitude === 'number' &&
        Number.isFinite(item.longitude)
    )
    .map((item, idx) => {
      const name = (item.name as string).trim();
      const admin1 = typeof item.admin1 === 'string' ? item.admin1.trim() : '';
      const country = typeof item.country === 'string' ? item.country.trim() : '';
      const id = item.id !== undefined ? `geo-${String(item.id)}` : `geo-${idx}`;
      return {
        id,
        cityName: admin1 && admin1 !== name ? `${name}, ${admin1}` : name,
        country,
        latitude: item.latitude as number,
        longitude: item.longitude as number,
      };
    });
}

/**
 * Fallback city search across curated winter-smog presets when offline.
 */
export function searchPresetCities(query: string): CitySearchResult[] {
  const qLower = query.trim().toLowerCase();
  if (!qLower) return [];
  return CITY_PRESETS.filter(
    (c) => c.cityName.toLowerCase().includes(qLower) || c.country.toLowerCase().includes(qLower)
  ).map((c) => ({
    id: c.id,
    cityName: c.cityName,
    country: c.country,
    latitude: c.latitude,
    longitude: c.longitude,
  }));
}

interface OpenMeteoAirQualityPayload {
  current?: {
    us_aqi?: number;
    pm10?: number;
    pm2_5?: number;
    nitrogen_dioxide?: number;
    ozone?: number;
    time?: string;
  };
  hourly?: {
    time?: string[];
    pm2_5?: Array<number | null>;
    us_aqi?: Array<number | null>;
    nitrogen_dioxide?: Array<number | null>;
  };
}

interface OpenMeteoWeatherPayload {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
  };
}

function finiteOr(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

/**
 * Converts Open-Meteo Air Quality & Weather payloads into normalized AirQualityTelemetry.
 */
export function buildTelemetryFromOpenMeteo(
  aqPayload: unknown,
  wxPayload: unknown,
  cityName: string,
  country: string,
  latitude: number,
  longitude: number,
  updatedAt: string = new Date().toISOString()
): AirQualityTelemetry {
  const aqData = (aqPayload && typeof aqPayload === 'object' ? aqPayload : {}) as OpenMeteoAirQualityPayload;
  const wxData = (wxPayload && typeof wxPayload === 'object' ? wxPayload : {}) as OpenMeteoWeatherPayload;

  const times = Array.isArray(aqData.hourly?.time) ? aqData.hourly.time : [];
  const hourlyPm25 = Array.isArray(aqData.hourly?.pm2_5) ? aqData.hourly.pm2_5 : [];
  const hourlyAqi = Array.isArray(aqData.hourly?.us_aqi) ? aqData.hourly.us_aqi : [];
  const hourlyNo2 = Array.isArray(aqData.hourly?.nitrogen_dioxide) ? aqData.hourly.nitrogen_dioxide : [];

  const fallbackPm25 = finiteOr(aqData.current?.pm2_5, 25);
  const fallbackAqi = finiteOr(aqData.current?.us_aqi, 60);
  const fallbackNo2 = finiteOr(aqData.current?.nitrogen_dioxide, 25);

  const hourly: HourlyAirPoint[] = times.slice(0, 24).map((t, i) => ({
    time: String(t),
    hourLabel: formatHourLabel(String(t)),
    pm25: Math.max(0, Math.round(finiteOr(hourlyPm25[i], fallbackPm25) * 10) / 10),
    usAqi: Math.max(0, Math.round(finiteOr(hourlyAqi[i], fallbackAqi))),
    no2: Math.max(0, Math.round(finiteOr(hourlyNo2[i], fallbackNo2))),
  }));

  return {
    cityName,
    country,
    latitude,
    longitude,
    usAqi: Math.max(0, Math.round(finiteOr(aqData.current?.us_aqi, hourly[0]?.usAqi ?? 50))),
    pm25: Math.max(0, Math.round(finiteOr(aqData.current?.pm2_5, hourly[0]?.pm25 ?? 15) * 10) / 10),
    pm10: Math.max(0, Math.round(finiteOr(aqData.current?.pm10, 25) * 10) / 10),
    no2: Math.max(0, Math.round(finiteOr(aqData.current?.nitrogen_dioxide, 20))),
    o3: Math.max(0, Math.round(finiteOr(aqData.current?.ozone, 35))),
    temperatureC: Math.round(finiteOr(wxData.current?.temperature_2m, 8) * 10) / 10,
    windSpeedKmh: Math.max(0, Math.round(finiteOr(wxData.current?.wind_speed_10m, 7) * 10) / 10),
    humidityPct: Math.max(0, Math.min(100, Math.round(finiteOr(wxData.current?.relative_humidity_2m, 70)))),
    updatedAt,
    source: 'open-meteo-live',
    hourly,
  };
}

/**
 * Resolves a deterministic regional winter baseline when external telemetry APIs are unreachable.
 */
export function resolveRegionalBaselineTelemetry(
  latitude: number,
  longitude: number,
  cityName: string,
  country: string,
  updatedAt: string = new Date().toISOString()
): AirQualityTelemetry {
  const presetMatch =
    CITY_PRESETS.find(
      (c) => Math.abs(c.latitude - latitude) < 0.5 && Math.abs(c.longitude - longitude) < 0.5
    ) ?? CITY_PRESETS[0];

  return {
    ...presetMatch.baselineTelemetry,
    cityName: cityName || presetMatch.cityName,
    country: country || presetMatch.country,
    latitude,
    longitude,
    updatedAt,
    source: 'regional-baseline',
  };
}

/**
 * Bounded TTL + FIFO/LRU cache for atmospheric telemetry lookups.
 */
export class TelemetryCache {
  private readonly store = new Map<string, { telemetry: AirQualityTelemetry; expiresAt: number }>();

  constructor(
    private readonly ttlMs: number = 5 * 60 * 1000,
    private readonly maxEntries: number = 100
  ) {}

  get(key: string, now: number = Date.now()): AirQualityTelemetry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return null;
    }
    // Refresh insertion order for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.telemetry;
  }

  set(key: string, telemetry: AirQualityTelemetry, now: number = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { telemetry, expiresAt: now + this.ttlMs });
  }

  get size(): number {
    return this.store.size;
  }
}

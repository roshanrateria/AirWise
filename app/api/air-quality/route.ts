import { NextRequest, NextResponse } from 'next/server';
import { CITY_PRESETS } from '@/lib/cities';
import type { AirQualityTelemetry, HourlyAirPoint } from '@/lib/types';

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const telemetryCache = new Map<string, { telemetry: AirQualityTelemetry; expiresAt: number }>();

function formatHourLabel(isoTime: string): string {
  const match = /T(\d{2}):/.exec(isoTime);
  if (!match) return isoTime;
  const hour24 = Number.parseInt(match[1], 10);
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12} ${suffix}`;
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q')?.trim();

  if (query !== undefined && query !== null && searchParams.has('q')) {
    if (query.length < 2 || query.length > 80) {
      return NextResponse.json(
        { error: 'Please enter between 2 and 80 characters for city search.' },
        { status: 400 }
      );
    }

    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=5&language=en&format=json`;
      const res = await fetchWithTimeout(geoUrl, 4500);
      if (!res.ok) throw new Error(`Geocoding status ${res.status}`);
      const data = (await res.json()) as {
        results?: Array<{
          id: number;
          name: string;
          country?: string;
          admin1?: string;
          latitude: number;
          longitude: number;
        }>;
      };

      const results = (data.results ?? []).map((item) => ({
        id: `geo-${item.id}`,
        cityName: item.admin1 && item.admin1 !== item.name ? `${item.name}, ${item.admin1}` : item.name,
        country: item.country ?? '',
        latitude: item.latitude,
        longitude: item.longitude,
      }));

      return NextResponse.json({ results });
    } catch {
      const qLower = query.toLowerCase();
      const matched = CITY_PRESETS.filter(
        (c) =>
          c.cityName.toLowerCase().includes(qLower) || c.country.toLowerCase().includes(qLower)
      ).map((c) => ({
        id: c.id,
        cityName: c.cityName,
        country: c.country,
        latitude: c.latitude,
        longitude: c.longitude,
      }));
      return NextResponse.json({ results: matched });
    }
  }

  const latParam = Number.parseFloat(searchParams.get('lat') ?? '');
  const lonParam = Number.parseFloat(searchParams.get('lon') ?? '');
  const cityName = (searchParams.get('city') ?? 'New Delhi').trim().slice(0, 80);
  const country = (searchParams.get('country') ?? '').trim().slice(0, 80);

  if (
    !Number.isFinite(latParam) ||
    !Number.isFinite(lonParam) ||
    latParam < -90 ||
    latParam > 90 ||
    lonParam < -180 ||
    lonParam > 180
  ) {
    return NextResponse.json(
      { error: 'Valid latitude (-90..90) and longitude (-180..180) are required.' },
      { status: 400 }
    );
  }

  const cacheKey = `${latParam.toFixed(2)},${lonParam.toFixed(2)}`;
  const cached = telemetryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({
      telemetry: {
        ...cached.telemetry,
        cityName: cityName || cached.telemetry.cityName,
        country: country || cached.telemetry.country,
      },
    });
  }

  try {
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latParam}&longitude=${lonParam}&current=us_aqi,pm10,pm2_5,nitrogen_dioxide,ozone&hourly=pm2_5,us_aqi,nitrogen_dioxide&forecast_days=1&timezone=auto`;
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latParam}&longitude=${lonParam}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`;

    const [aqRes, wxRes] = await Promise.all([
      fetchWithTimeout(aqUrl, 4500),
      fetchWithTimeout(wxUrl, 4500),
    ]);

    if (!aqRes.ok || !wxRes.ok) {
      throw new Error('Upstream Open-Meteo error');
    }

    const aqData = (await aqRes.json()) as {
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
    };

    const wxData = (await wxRes.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
      };
    };

    const times = aqData.hourly?.time ?? [];
    const hourlyPm25 = aqData.hourly?.pm2_5 ?? [];
    const hourlyAqi = aqData.hourly?.us_aqi ?? [];
    const hourlyNo2 = aqData.hourly?.nitrogen_dioxide ?? [];

    const hourly: HourlyAirPoint[] = times.slice(0, 24).map((t, i) => ({
      time: t,
      hourLabel: formatHourLabel(t),
      pm25: Math.round((hourlyPm25[i] ?? aqData.current?.pm2_5 ?? 25) * 10) / 10,
      usAqi: Math.round(hourlyAqi[i] ?? aqData.current?.us_aqi ?? 60),
      no2: Math.round(hourlyNo2[i] ?? aqData.current?.nitrogen_dioxide ?? 25),
    }));

    const telemetry: AirQualityTelemetry = {
      cityName,
      country,
      latitude: latParam,
      longitude: lonParam,
      usAqi: Math.round(aqData.current?.us_aqi ?? hourly[0]?.usAqi ?? 50),
      pm25: Math.round((aqData.current?.pm2_5 ?? hourly[0]?.pm25 ?? 15) * 10) / 10,
      pm10: Math.round((aqData.current?.pm10 ?? 25) * 10) / 10,
      no2: Math.round(aqData.current?.nitrogen_dioxide ?? 20),
      o3: Math.round(aqData.current?.ozone ?? 35),
      temperatureC: Math.round((wxData.current?.temperature_2m ?? 8) * 10) / 10,
      windSpeedKmh: Math.round((wxData.current?.wind_speed_10m ?? 7) * 10) / 10,
      humidityPct: Math.round(wxData.current?.relative_humidity_2m ?? 70),
      updatedAt: new Date().toISOString(),
      source: 'open-meteo-live',
      hourly,
    };

    if (telemetryCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = telemetryCache.keys().next().value;
      if (oldestKey) telemetryCache.delete(oldestKey);
    }
    telemetryCache.set(cacheKey, {
      telemetry,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return NextResponse.json({ telemetry });
  } catch {
    // Graceful regional baseline if external telemetry API is unreachable
    const presetMatch =
      CITY_PRESETS.find(
        (c) =>
          Math.abs(c.latitude - latParam) < 0.5 && Math.abs(c.longitude - lonParam) < 0.5
      ) ?? CITY_PRESETS[0];

    const telemetry: AirQualityTelemetry = {
      ...presetMatch.baselineTelemetry,
      cityName: cityName || presetMatch.cityName,
      country: country || presetMatch.country,
      latitude: latParam,
      longitude: lonParam,
      updatedAt: new Date().toISOString(),
      source: 'regional-baseline',
    };

    return NextResponse.json({ telemetry });
  }
}

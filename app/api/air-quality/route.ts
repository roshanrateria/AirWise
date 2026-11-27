import { NextRequest, NextResponse } from 'next/server';
import {
  buildTelemetryFromOpenMeteo,
  normalizeGeocodingResults,
  resolveRegionalBaselineTelemetry,
  searchPresetCities,
  TelemetryCache,
  validateCoordinates,
  validateSearchQuery,
} from '@/lib/telemetry';

const telemetryCache = new TelemetryCache(5 * 60 * 1000, 100);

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

  if (searchParams.has('q')) {
    const query = validateSearchQuery(searchParams.get('q'));
    if (!query) {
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
      const data: unknown = await res.json();
      return NextResponse.json({ results: normalizeGeocodingResults(data) });
    } catch {
      return NextResponse.json({ results: searchPresetCities(query) });
    }
  }

  const coords = validateCoordinates(searchParams.get('lat'), searchParams.get('lon'));
  if (!coords) {
    return NextResponse.json(
      { error: 'Valid latitude (-90..90) and longitude (-180..180) are required.' },
      { status: 400 }
    );
  }

  const cityName = (searchParams.get('city') ?? 'New Delhi').trim().slice(0, 80);
  const country = (searchParams.get('country') ?? '').trim().slice(0, 80);
  const cacheKey = `${coords.lat.toFixed(2)},${coords.lon.toFixed(2)}`;

  const cached = telemetryCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({
      telemetry: {
        ...cached,
        cityName: cityName || cached.cityName,
        country: country || cached.country,
      },
    });
  }

  try {
    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${coords.lat}&longitude=${coords.lon}&current=us_aqi,pm10,pm2_5,nitrogen_dioxide,ozone&hourly=pm2_5,us_aqi,nitrogen_dioxide&forecast_days=1&timezone=auto`;
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`;

    const [aqRes, wxRes] = await Promise.all([
      fetchWithTimeout(aqUrl, 4500),
      fetchWithTimeout(wxUrl, 4500),
    ]);

    if (!aqRes.ok || !wxRes.ok) {
      throw new Error('Upstream Open-Meteo error');
    }

    const [aqData, wxData]: [unknown, unknown] = await Promise.all([aqRes.json(), wxRes.json()]);
    const telemetry = buildTelemetryFromOpenMeteo(
      aqData,
      wxData,
      cityName,
      country,
      coords.lat,
      coords.lon
    );

    telemetryCache.set(cacheKey, telemetry);
    return NextResponse.json({ telemetry });
  } catch {
    const telemetry = resolveRegionalBaselineTelemetry(
      coords.lat,
      coords.lon,
      cityName,
      country
    );
    return NextResponse.json({ telemetry });
  }
}

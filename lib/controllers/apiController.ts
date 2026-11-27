import { NextRequest, NextResponse } from 'next/server';
import { sanitizeHouseholdProfile, sanitizeTelemetry } from '../validators/payloadSanitizers';
import { askAirQualityAdvisor, GeminiServiceError, generateTailoredGuidance } from '../gemini';
import {
  buildTelemetryFromOpenMeteo,
  normalizeGeocodingResults,
  resolveRegionalBaselineTelemetry,
  searchPresetCities,
  TelemetryCache,
  validateCoordinates,
  validateSearchQuery,
} from '../telemetry';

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

/**
 * Controller for GET /api/air-quality (global city search or live telemetry + baseline fallback).
 */
export async function handleAirQualityGet(req: NextRequest): Promise<NextResponse> {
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

/**
 * Controller for POST /api/guidance (validates household/telemetry inputs and generates action plan).
 */
export async function handleGuidancePost(req: NextRequest): Promise<NextResponse> {
  let body: { profile?: unknown; telemetry?: unknown };
  try {
    body = (await req.json()) as { profile?: unknown; telemetry?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const profile = sanitizeHouseholdProfile(body?.profile);
    const telemetry = sanitizeTelemetry(body?.telemetry);

    if (!profile || !telemetry) {
      return NextResponse.json(
        { error: 'Invalid household profile or air quality telemetry payload.' },
        { status: 400 }
      );
    }

    const plan = await generateTailoredGuidance(profile, telemetry);
    return NextResponse.json({ plan });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : 'Unable to generate guidance from the AI service.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

/**
 * Controller for POST /api/ask (validates question, household, and telemetry for advisor Q&A).
 */
export async function handleAskPost(req: NextRequest): Promise<NextResponse> {
  let body: { question?: unknown; profile?: unknown; telemetry?: unknown };
  try {
    body = (await req.json()) as {
      question?: unknown;
      profile?: unknown;
      telemetry?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const question =
      typeof body?.question === 'string' ? body.question.trim().slice(0, 400) : '';
    if (question.length < 4) {
      return NextResponse.json(
        { error: 'Please ask a question with at least 4 characters.' },
        { status: 400 }
      );
    }

    const profile = sanitizeHouseholdProfile(body?.profile);
    const telemetry = sanitizeTelemetry(body?.telemetry);

    if (!profile || !telemetry) {
      return NextResponse.json(
        { error: 'Valid household profile and current air telemetry are required.' },
        { status: 400 }
      );
    }

    const result = await askAirQualityAdvisor(question, profile, telemetry);
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    const message =
      err instanceof Error ? err.message : 'Unable to reach the AI advisor right now.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { sanitizeHouseholdProfile } from '@/lib/airQuality';
import { generateTailoredGuidance } from '@/lib/gemini';
import type { AirQualityTelemetry } from '@/lib/types';

function validateTelemetry(input: unknown): AirQualityTelemetry | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  if (
    typeof obj.cityName !== 'string' ||
    typeof obj.usAqi !== 'number' ||
    typeof obj.pm25 !== 'number' ||
    !Number.isFinite(obj.usAqi) ||
    !Number.isFinite(obj.pm25)
  ) {
    return null;
  }

  return {
    cityName: obj.cityName.trim().slice(0, 80),
    country: typeof obj.country === 'string' ? obj.country.trim().slice(0, 80) : '',
    latitude: typeof obj.latitude === 'number' && Number.isFinite(obj.latitude) ? obj.latitude : 0,
    longitude: typeof obj.longitude === 'number' && Number.isFinite(obj.longitude) ? obj.longitude : 0,
    usAqi: Math.max(0, Math.min(999, Math.round(obj.usAqi))),
    pm25: Math.max(0, Math.min(2000, Number(obj.pm25))),
    pm10: typeof obj.pm10 === 'number' && Number.isFinite(obj.pm10) ? Math.max(0, obj.pm10) : 0,
    no2: typeof obj.no2 === 'number' && Number.isFinite(obj.no2) ? Math.max(0, obj.no2) : 0,
    o3: typeof obj.o3 === 'number' && Number.isFinite(obj.o3) ? Math.max(0, obj.o3) : 0,
    temperatureC:
      typeof obj.temperatureC === 'number' && Number.isFinite(obj.temperatureC)
        ? obj.temperatureC
        : 10,
    windSpeedKmh:
      typeof obj.windSpeedKmh === 'number' && Number.isFinite(obj.windSpeedKmh)
        ? Math.max(0, obj.windSpeedKmh)
        : 5,
    humidityPct:
      typeof obj.humidityPct === 'number' && Number.isFinite(obj.humidityPct)
        ? Math.max(0, Math.min(100, obj.humidityPct))
        : 70,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    source: obj.source === 'open-meteo-live' ? 'open-meteo-live' : 'regional-baseline',
    hourly: Array.isArray(obj.hourly) ? obj.hourly.slice(0, 24) : [],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { profile?: unknown; telemetry?: unknown };
    const profile = sanitizeHouseholdProfile(body?.profile);
    const telemetry = validateTelemetry(body?.telemetry);

    if (!profile || !telemetry) {
      return NextResponse.json(
        { error: 'Invalid household profile or air quality telemetry payload.' },
        { status: 400 }
      );
    }

    const plan = await generateTailoredGuidance(profile, telemetry);
    return NextResponse.json({ plan });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate guidance from the AI service.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

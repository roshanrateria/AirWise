import { NextRequest, NextResponse } from 'next/server';
import { sanitizeHouseholdProfile } from '@/lib/airQuality';
import { askAirQualityAdvisor } from '@/lib/gemini';
import type { AirQualityTelemetry } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      question?: unknown;
      profile?: unknown;
      telemetry?: unknown;
    };

    const question =
      typeof body?.question === 'string' ? body.question.trim().slice(0, 400) : '';
    if (question.length < 4) {
      return NextResponse.json(
        { error: 'Please ask a question with at least 4 characters.' },
        { status: 400 }
      );
    }

    const profile = sanitizeHouseholdProfile(body?.profile);
    const rawTel = body?.telemetry as Partial<AirQualityTelemetry> | undefined;

    if (
      !profile ||
      !rawTel ||
      typeof rawTel.cityName !== 'string' ||
      typeof rawTel.usAqi !== 'number' ||
      typeof rawTel.pm25 !== 'number'
    ) {
      return NextResponse.json(
        { error: 'Valid household profile and current air telemetry are required.' },
        { status: 400 }
      );
    }

    const telemetry: AirQualityTelemetry = {
      cityName: rawTel.cityName.slice(0, 80),
      country: typeof rawTel.country === 'string' ? rawTel.country.slice(0, 80) : '',
      latitude: typeof rawTel.latitude === 'number' ? rawTel.latitude : profile.latitude,
      longitude: typeof rawTel.longitude === 'number' ? rawTel.longitude : profile.longitude,
      usAqi: Math.max(0, Math.round(rawTel.usAqi)),
      pm25: Math.max(0, Number(rawTel.pm25)),
      pm10: typeof rawTel.pm10 === 'number' ? Math.max(0, rawTel.pm10) : 0,
      no2: typeof rawTel.no2 === 'number' ? Math.max(0, rawTel.no2) : 0,
      o3: typeof rawTel.o3 === 'number' ? Math.max(0, rawTel.o3) : 0,
      temperatureC: typeof rawTel.temperatureC === 'number' ? rawTel.temperatureC : 10,
      windSpeedKmh: typeof rawTel.windSpeedKmh === 'number' ? Math.max(0, rawTel.windSpeedKmh) : 5,
      humidityPct: typeof rawTel.humidityPct === 'number' ? rawTel.humidityPct : 70,
      updatedAt: typeof rawTel.updatedAt === 'string' ? rawTel.updatedAt : new Date().toISOString(),
      source: rawTel.source === 'open-meteo-live' ? 'open-meteo-live' : 'regional-baseline',
      hourly: Array.isArray(rawTel.hourly) ? rawTel.hourly.slice(0, 24) : [],
    };

    const result = await askAirQualityAdvisor(question, profile, telemetry);
    return NextResponse.json({ result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach the AI advisor right now.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

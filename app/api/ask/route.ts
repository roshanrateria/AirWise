import { NextRequest, NextResponse } from 'next/server';
import { sanitizeHouseholdProfile, sanitizeTelemetry } from '@/lib/airQuality';
import { askAirQualityAdvisor, GeminiServiceError } from '@/lib/gemini';

export async function POST(req: NextRequest) {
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

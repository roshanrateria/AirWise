import { NextRequest, NextResponse } from 'next/server';
import { sanitizeHouseholdProfile, sanitizeTelemetry } from '@/lib/airQuality';
import { generateTailoredGuidance } from '@/lib/gemini';

export async function POST(req: NextRequest) {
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
    const message =
      err instanceof Error ? err.message : 'Unable to generate guidance from the AI service.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

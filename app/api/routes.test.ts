import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as getAirQuality } from './air-quality/route';
import { POST as postAsk } from './ask/route';
import { POST as postGuidance } from './guidance/route';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from '@/lib/cities';

const SAMPLE_TELEMETRY = {
  ...CITY_PRESETS[0].baselineTelemetry,
  updatedAt: '2026-11-27T08:00:00.000Z',
  source: 'regional-baseline' as const,
};

test('GET /api/air-quality returns 400 on invalid query length or invalid coordinates', async () => {
  const shortQueryReq = new NextRequest('http://localhost:3000/api/air-quality?q=a');
  const shortQueryRes = await getAirQuality(shortQueryReq);
  assert.equal(shortQueryRes.status, 400);

  const badCoordsReq = new NextRequest('http://localhost:3000/api/air-quality?lat=120&lon=10');
  const badCoordsRes = await getAirQuality(badCoordsReq);
  assert.equal(badCoordsRes.status, 400);

  const missingCoordsReq = new NextRequest('http://localhost:3000/api/air-quality');
  const missingCoordsRes = await getAirQuality(missingCoordsReq);
  assert.equal(missingCoordsRes.status, 400);
});

test('POST /api/guidance validates JSON, profile/telemetry payloads, and missing API key cleanly', async () => {
  const badJsonReq = new NextRequest('http://localhost:3000/api/guidance', {
    method: 'POST',
    body: '{invalid-json',
    headers: { 'Content-Type': 'application/json' },
  });
  const badJsonRes = await postGuidance(badJsonReq);
  assert.equal(badJsonRes.status, 400);

  const invalidPayloadReq = new NextRequest('http://localhost:3000/api/guidance', {
    method: 'POST',
    body: JSON.stringify({ profile: { cityName: 'Bad', latitude: 999 }, telemetry: SAMPLE_TELEMETRY }),
    headers: { 'Content-Type': 'application/json' },
  });
  const invalidPayloadRes = await postGuidance(invalidPayloadReq);
  assert.equal(invalidPayloadRes.status, 400);

  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const validReq = new NextRequest('http://localhost:3000/api/guidance', {
      method: 'POST',
      body: JSON.stringify({ profile: DEFAULT_HOUSEHOLD_PROFILE, telemetry: SAMPLE_TELEMETRY }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await postGuidance(validReq);
    assert.equal(res.status, 503);
    const data = (await res.json()) as { error: string };
    assert.match(data.error, /GEMINI_API_KEY/);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('POST /api/ask validates JSON, minimum question length, payloads, and missing API key cleanly', async () => {
  const badJsonReq = new NextRequest('http://localhost:3000/api/ask', {
    method: 'POST',
    body: 'not-json',
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await postAsk(badJsonReq)).status, 400);

  const shortQReq = new NextRequest('http://localhost:3000/api/ask', {
    method: 'POST',
    body: JSON.stringify({
      question: 'hi',
      profile: DEFAULT_HOUSEHOLD_PROFILE,
      telemetry: SAMPLE_TELEMETRY,
    }),
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await postAsk(shortQReq)).status, 400);

  const badTelemetryReq = new NextRequest('http://localhost:3000/api/ask', {
    method: 'POST',
    body: JSON.stringify({
      question: 'Should we open windows?',
      profile: DEFAULT_HOUSEHOLD_PROFILE,
      telemetry: { cityName: '' },
    }),
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await postAsk(badTelemetryReq)).status, 400);

  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
  try {
    const missingKeyReq = new NextRequest('http://localhost:3000/api/ask', {
      method: 'POST',
      body: JSON.stringify({
        question: 'Should we open windows today?',
        profile: DEFAULT_HOUSEHOLD_PROFILE,
        telemetry: SAMPLE_TELEMETRY,
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await postAsk(missingKeyReq);
    assert.equal(res.status, 503);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

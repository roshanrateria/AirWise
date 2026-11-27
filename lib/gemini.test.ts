import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from './cities';
import {
  buildAdvisorMessages,
  buildGuidanceMessages,
  FAST_GEMINI_MODEL,
  formatReadableGeminiError,
  GeminiServiceError,
  normalizeAdvisorAnswer,
  normalizeGuidancePlan,
} from './gemini';
import type { AirQualityTelemetry } from './types';

const SAMPLE_TELEMETRY: AirQualityTelemetry = {
  ...CITY_PRESETS[2].baselineTelemetry,
  updatedAt: '2026-11-27T08:00:00.000Z',
  source: 'regional-baseline',
};

test('formatReadableGeminiError maps status codes cleanly without exposing raw secrets or JSON', () => {
  assert.deepEqual(formatReadableGeminiError(new Error('API_KEY_INVALID 403')), {
    message: 'Gemini API key is missing or invalid in server settings.',
    statusCode: 503,
  });
  assert.deepEqual(formatReadableGeminiError(new Error('503 UNAVAILABLE high demand')), {
    message: 'The AI service is temporarily busy. Please click Retry in a moment.',
    statusCode: 503,
  });
  assert.deepEqual(formatReadableGeminiError(new Error('429 RESOURCE_EXHAUSTED')), {
    message: 'Rate limit reached on the AI service. Please wait a few seconds and retry.',
    statusCode: 429,
  });
  assert.deepEqual(formatReadableGeminiError(new Error('Request timed out')), {
    message: 'The AI service took too long to respond. Please click Retry.',
    statusCode: 504,
  });
  assert.deepEqual(formatReadableGeminiError(new Error('Unexpected upstream glitch')), {
    message: 'Unable to reach the AI guidance service right now. Please try again.',
    statusCode: 502,
  });
});

test('buildGuidanceMessages and buildAdvisorMessages ground prompts in local telemetry and household context', () => {
  const guidance = buildGuidanceMessages(DEFAULT_HOUSEHOLD_PROFILE, SAMPLE_TELEMETRY);
  assert.match(guidance.systemInstruction, /EXACTLY 6/);
  assert.match(guidance.prompt, /Salt Lake City/);
  assert.match(guidance.prompt, /BEST 2-HR VENTILATION WINDOW: 1 PM to 2 PM/);
  assert.match(guidance.prompt, /car_solo/);

  const advisor = buildAdvisorMessages('Can kids play outside?', DEFAULT_HOUSEHOLD_PROFILE, SAMPLE_TELEMETRY);
  assert.match(advisor.prompt, /CITY: Salt Lake City/);
  assert.match(advisor.prompt, /QUESTION: Can kids play outside\?/);
});

test('normalizeGuidancePlan deduplicates action IDs, clamps impact numbers, and rejects empty payloads', () => {
  assert.throws(() => normalizeGuidancePlan(null, FAST_GEMINI_MODEL), GeminiServiceError);
  assert.throws(() => normalizeGuidancePlan({ actions: [] }, FAST_GEMINI_MODEL), GeminiServiceError);

  const plan = normalizeGuidancePlan(
    {
      headline: '  Protect kids from Salt Lake City basin inversion  ',
      inversionExplanation: 'Cold air traps morning commute exhaust.',
      bestVentilationWindow: 'Ventilate briefly 1 PM–2 PM.',
      outdoorSafetySummary: 'Sensitive groups avoid peak hours.',
      communityMultiplierNote: '20 homes switching saves 60 kg CO2e.',
      actions: [
        {
          id: 'shift-commute',
          category: 'routine',
          title: 'Shift school drop-off',
          timeWindow: '9 AM',
          steps: 'Combine errands after morning inversion lifts.',
          directImpact: 'Avoids peak roadside NO2.',
          healthBenefit: 'Protects children airways.',
          emissionSavings: '1.2 kg CO2e/day.',
          exposureReductionPct: 95,
          co2eSavedKgPerDay: 20,
          pm25AvoidedMgPerDay: 900,
          difficulty: 'Zero-Cost',
        },
        {
          id: 'shift-commute',
          category: 'bad-category',
          title: 'Run kitchen hood + HEPA',
          timeWindow: 'Dinner',
          steps: 'Run exhaust fan on medium while cooking.',
          directImpact: 'Captures stove particulates.',
          healthBenefit: 'Cuts indoor PM2.5.',
          emissionSavings: 'Low power draw.',
          exposureReductionPct: 1,
          co2eSavedKgPerDay: -3,
          pm25AvoidedMgPerDay: -10,
          difficulty: 'weird',
        },
      ],
    },
    FAST_GEMINI_MODEL,
    '2026-11-27T08:00:00.000Z'
  );

  assert.equal(plan.modelUsed, FAST_GEMINI_MODEL);
  assert.equal(plan.actions.length, 2);
  assert.equal(plan.actions[0].id, 'shift-commute');
  assert.equal(plan.actions[1].id, 'shift-commute-2');
  assert.equal(plan.actions[0].exposureReductionPct, 60);
  assert.equal(plan.actions[0].co2eSavedKgPerDay, 12);
  assert.equal(plan.actions[0].pm25AvoidedMgPerDay, 450);
  assert.equal(plan.actions[1].category, 'routine');
  assert.equal(plan.actions[1].difficulty, 'Zero-Cost');
  assert.equal(plan.actions[1].exposureReductionPct, 5);
  assert.equal(plan.actions[1].co2eSavedKgPerDay, 0);
  assert.equal(plan.actions[1].pm25AvoidedMgPerDay, 0);
});

test('normalizeAdvisorAnswer validates answer text and bounds quickSteps to 4 items', () => {
  assert.throws(() => normalizeAdvisorAnswer({ answer: '  ' }, FAST_GEMINI_MODEL), GeminiServiceError);

  const result = normalizeAdvisorAnswer(
    {
      answer: 'Wait until 1 PM when PM2.5 dips.',
      directImpactSummary: 'Cuts exposure by 40%.',
      quickSteps: ['Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5'],
    },
    FAST_GEMINI_MODEL
  );

  assert.equal(result.quickSteps.length, 4);
  assert.equal(result.modelUsed, FAST_GEMINI_MODEL);
});

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  assessWinterInversionRisk,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
} from './airQuality';
import type {
  AirQualityTelemetry,
  GuidanceAction,
  GuidanceCategory,
  GuidancePlan,
  HouseholdProfile,
} from './types';

export const FAST_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const FALLBACK_FAST_MODEL = 'gemini-4-hydrogen';

export class GeminiServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502
  ) {
    super(message);
    this.name = 'GeminiServiceError';
  }
}

export interface AdvisorAnswer {
  answer: string;
  directImpactSummary: string;
  quickSteps: string[];
  modelUsed: string;
}

/**
 * Maps raw Gemini SDK or network errors into user-safe messages and HTTP status codes.
 */
export function formatReadableGeminiError(err: unknown): {
  message: string;
  statusCode: number;
} {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('GEMINI_API_KEY')) {
    return {
      message: 'Gemini API key is missing or invalid in server settings.',
      statusCode: 503,
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      message: 'The AI service is temporarily busy. Please click Retry in a moment.',
      statusCode: 503,
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      message: 'Rate limit reached on the AI service. Please wait a few seconds and retry.',
      statusCode: 429,
    };
  }
  if (raw.includes('timed out')) {
    return {
      message: 'The AI service took too long to respond. Please click Retry.',
      statusCode: 504,
    };
  }
  return {
    message: 'Unable to reach the AI guidance service right now. Please try again.',
    statusCode: 502,
  };
}

/**
 * Builds the system instruction and prompt payload for daily guidance generation.
 */
export function buildGuidanceMessages(
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): { systemInstruction: string; prompt: string } {
  const aqiClass = classifyUsAqi(telemetry.usAqi);
  const inversion = assessWinterInversionRisk(
    telemetry.temperatureC,
    telemetry.windSpeedKmh,
    telemetry.pm25
  );
  const ventWindow = findBestVentilationWindow(telemetry.hourly);
  const baselineIndoorPm25 = estimateIndoorPm25(telemetry.pm25, profile);

  const systemInstruction = [
    'You are AirWise, a practical urban environmental health & clean-air advisor.',
    'Audience: families and neighborhoods navigating severe winter smog and urban air pollution.',
    'Generate EXACTLY 6 concrete, locally relevant actions: 2 in category "routine" (low-emission daily routines timed to pollution peaks), 2 in category "indoor" (indoor air quality hacks), and 2 in category "alternative" (sustainable low-emission swaps for commute, heating, or cooking).',
    'Rules:',
    '- Be concise, specific, and practical (no vague platitudes). Reference the exact city, weather, ventilation window, and household setup.',
    '- Clearly explain the DIRECT IMPACT of each choice in plain terms with realistic quantitative estimates.',
    '- Realistic impact bounds: exposureReductionPct between 5 and 55; co2eSavedKgPerDay between 0.1 and 8.5; pm25AvoidedMgPerDay between 5 and 350.',
    '- Avoid medical diagnosis; focus on practical exposure reduction and emission cuts.',
  ].join('\n');

  const prompt = [
    `LOCATION: ${telemetry.cityName}, ${telemetry.country}`,
    `LIVE CONDITIONS: US AQI ${telemetry.usAqi} (${aqiClass.label}), PM2.5 ${telemetry.pm25} µg/m³, PM10 ${telemetry.pm10} µg/m³, NO2 ${telemetry.no2} µg/m³, Temp ${telemetry.temperatureC}°C, Wind ${telemetry.windSpeedKmh} km/h, Humidity ${telemetry.humidityPct}%`,
    `WINTER INVERSION RISK: ${inversion.riskLevel} (${inversion.score}/100) — ${inversion.reason}`,
    `BEST 2-HR VENTILATION WINDOW: ${ventWindow.startLabel} to ${ventWindow.endLabel} (avg PM2.5 ${ventWindow.avgPm25} µg/m³)`,
    `HOUSEHOLD PROFILE: ${profile.householdSize} people, sensitive groups: ${profile.sensitiveGroups.length ? profile.sensitiveGroups.join(', ') : 'none listed'}, commute: ${profile.commuteMode} (${profile.commuteDistanceKm} km round-trip), cooking: ${profile.cookingFuel}, heating: ${profile.heatingType}, HEPA purifier: ${profile.hasHepaPurifier ? 'yes' : 'no'}, windows: ${profile.windowDraftLevel}, estimated baseline indoor PM2.5: ${baselineIndoorPm25} µg/m³.`,
    'Produce a tailored daily protection and low-emission action plan with direct impact explanations.',
  ].join('\n');

  return { systemInstruction, prompt };
}

/**
 * Builds the system instruction and prompt payload for contextual Q&A.
 */
export function buildAdvisorMessages(
  question: string,
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): { systemInstruction: string; prompt: string } {
  const aqiClass = classifyUsAqi(telemetry.usAqi);
  const ventWindow = findBestVentilationWindow(telemetry.hourly);

  const systemInstruction = [
    'You are AirWise, a concise urban air quality advisor for families.',
    'Answer the user question directly using their exact local air quality data and household context.',
    'Always explain the direct health or emissions impact of your recommendation in concrete numbers or clear cause-and-effect.',
    'Keep the main answer under 90 words and provide 3 crisp, immediately actionable steps.',
  ].join('\n');

  const prompt = [
    `CITY: ${telemetry.cityName}, ${telemetry.country} | US AQI: ${telemetry.usAqi} (${aqiClass.label}) | PM2.5: ${telemetry.pm25} µg/m³ | NO2: ${telemetry.no2} µg/m³ | Wind: ${telemetry.windSpeedKmh} km/h | Temp: ${telemetry.temperatureC}°C`,
    `CLEANEST WINDOW: ${ventWindow.startLabel}–${ventWindow.endLabel} (${ventWindow.avgPm25} µg/m³)`,
    `HOUSEHOLD: ${profile.householdSize} people, sensitive: ${profile.sensitiveGroups.join(', ') || 'none'}, commute: ${profile.commuteMode}, cooking: ${profile.cookingFuel}, heating: ${profile.heatingType}, HEPA: ${profile.hasHepaPurifier ? 'yes' : 'no'}, windows: ${profile.windowDraftLevel}`,
    `QUESTION: ${question}`,
  ].join('\n');

  return { systemInstruction, prompt };
}

function asTrimmedString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

/**
 * Normalizes and bounds a parsed Gemini guidance response into a safe GuidancePlan.
 */
export function normalizeGuidancePlan(
  raw: unknown,
  modelUsed: string,
  generatedAt: string = new Date().toISOString()
): GuidancePlan {
  if (!raw || typeof raw !== 'object') {
    throw new GeminiServiceError('Gemini returned a malformed guidance payload.', 502);
  }
  const parsed = raw as Record<string, unknown>;
  const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
  if (rawActions.length === 0) {
    throw new GeminiServiceError('Gemini returned an empty action list.', 502);
  }

  const usedIds = new Set<string>();
  const normalizedActions: GuidanceAction[] = rawActions
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((a, idx) => {
      const validCat: GuidanceCategory =
        a.category === 'routine' || a.category === 'indoor' || a.category === 'alternative'
          ? a.category
          : idx < 2
          ? 'routine'
          : idx < 4
          ? 'indoor'
          : 'alternative';
      const validDiff: GuidanceAction['difficulty'] =
        a.difficulty === 'Zero-Cost' ||
        a.difficulty === 'Low-Cost' ||
        a.difficulty === 'Habit Shift'
          ? a.difficulty
          : 'Zero-Cost';

      const baseId =
        typeof a.id === 'string' && a.id.trim().length > 0
          ? a.id.trim().slice(0, 48)
          : `action-${idx + 1}`;
      const uniqueId = usedIds.has(baseId) ? `${baseId}-${idx + 1}` : baseId;
      usedIds.add(uniqueId);

      const rawPct = Number(a.exposureReductionPct);
      const rawCo2 = Number(a.co2eSavedKgPerDay);
      const rawPm25 = Number(a.pm25AvoidedMgPerDay);

      return {
        id: uniqueId,
        category: validCat,
        title: asTrimmedString(a.title, `Clean-Air Action ${idx + 1}`),
        timeWindow: asTrimmedString(a.timeWindow, 'Today'),
        steps: asTrimmedString(a.steps, 'Follow local air quality timing guidance.'),
        directImpact: asTrimmedString(a.directImpact, 'Reduces direct household particulate exposure.'),
        healthBenefit: asTrimmedString(a.healthBenefit, 'Protects respiratory health during smog peaks.'),
        emissionSavings: asTrimmedString(a.emissionSavings, 'Lowers daily household emissions.'),
        exposureReductionPct: Math.min(
          60,
          Math.max(5, Math.round(Number.isFinite(rawPct) ? rawPct : 15))
        ),
        co2eSavedKgPerDay: Math.min(
          12,
          Math.max(0, Math.round((Number.isFinite(rawCo2) ? rawCo2 : 0.2) * 10) / 10)
        ),
        pm25AvoidedMgPerDay: Math.min(
          450,
          Math.max(0, Math.round(Number.isFinite(rawPm25) ? rawPm25 : 15))
        ),
        difficulty: validDiff,
      };
    });

  if (normalizedActions.length === 0) {
    throw new GeminiServiceError('Gemini returned no valid guidance actions.', 502);
  }

  return {
    headline: asTrimmedString(parsed.headline, 'Daily Clean-Air Action Plan'),
    inversionExplanation: asTrimmedString(
      parsed.inversionExplanation,
      'Local winter weather conditions can trap emissions near street level.'
    ),
    bestVentilationWindow: asTrimmedString(
      parsed.bestVentilationWindow,
      'Time brief ventilation to the afternoon dip in PM2.5.'
    ),
    outdoorSafetySummary: asTrimmedString(
      parsed.outdoorSafetySummary,
      'Limit strenuous outdoor exertion during peak morning and evening smog.'
    ),
    communityMultiplierNote: asTrimmedString(
      parsed.communityMultiplierNote,
      'Coordinated low-emission routines across nearby households amplify local air improvements.'
    ),
    actions: normalizedActions,
    modelUsed,
    generatedAt,
  };
}

/**
 * Normalizes a parsed Gemini Q&A response into a safe AdvisorAnswer.
 */
export function normalizeAdvisorAnswer(raw: unknown, modelUsed: string): AdvisorAnswer {
  if (!raw || typeof raw !== 'object') {
    throw new GeminiServiceError('Gemini returned a malformed advisor response.', 502);
  }
  const parsed = raw as Record<string, unknown>;
  const answer = asTrimmedString(parsed.answer);
  if (!answer) {
    throw new GeminiServiceError('Gemini returned an empty advisor answer.', 502);
  }

  const quickSteps = Array.isArray(parsed.quickSteps)
    ? parsed.quickSteps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 4)
    : [];

  return {
    answer,
    directImpactSummary: asTrimmedString(
      parsed.directImpactSummary,
      'Timing activities and filtration reduces peak fine-particulate exposure.'
    ),
    quickSteps,
    modelUsed,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError('GEMINI_API_KEY is not configured on the server.', 503);
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs = 14000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Request timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withModelFallback<T>(
  runWithModel: (modelName: string) => Promise<T>
): Promise<{ result: T; modelUsed: string }> {
  const models = [FAST_GEMINI_MODEL, FAST_GEMINI_MODEL, FALLBACK_FAST_MODEL];
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    try {
      const result = await withTimeout(runWithModel(models[i]), 14000);
      return { result, modelUsed: models[i] };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('timed out') ||
        msg.includes('fetch');
      if (!isTransient || i === models.length - 1) {
        break;
      }
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }

  if (lastError instanceof GeminiServiceError) {
    throw lastError;
  }
  const formatted = formatReadableGeminiError(lastError);
  throw new GeminiServiceError(formatted.message, formatted.statusCode);
}

export async function generateTailoredGuidance(
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): Promise<GuidancePlan> {
  const ai = getGeminiClient();
  const { systemInstruction, prompt } = buildGuidanceMessages(profile, telemetry);

  const { result: response, modelUsed } = await withModelFallback((modelName) =>
    ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction,
        maxOutputTokens: 1600,
        ...(modelName === FALLBACK_FAST_MODEL
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: 'Crisp 1-sentence summary of today’s air quality strategy for this family.',
            },
            inversionExplanation: {
              type: Type.STRING,
              description: '1-2 sentences explaining how today’s local weather and winter smog conditions behave.',
            },
            bestVentilationWindow: {
              type: Type.STRING,
              description: 'Clear instruction on when (or whether) to open windows today.',
            },
            outdoorSafetySummary: {
              type: Type.STRING,
              description: 'Direct advice on outdoor timing, mask grade if needed, and sensitive group precautions.',
            },
            communityMultiplierNote: {
              type: Type.STRING,
              description: '1-2 sentences showing the measurable neighborhood impact if 20 nearby households adopt these swaps.',
            },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    description: 'One of: routine, indoor, alternative',
                  },
                  title: { type: Type.STRING },
                  timeWindow: { type: Type.STRING },
                  steps: { type: Type.STRING },
                  directImpact: {
                    type: Type.STRING,
                    description: 'Clear explanation of how this choice directly alters inhaled exposure or local emissions.',
                  },
                  healthBenefit: { type: Type.STRING },
                  emissionSavings: { type: Type.STRING },
                  exposureReductionPct: { type: Type.NUMBER },
                  co2eSavedKgPerDay: { type: Type.NUMBER },
                  pm25AvoidedMgPerDay: { type: Type.NUMBER },
                  difficulty: {
                    type: Type.STRING,
                    description: 'One of: Zero-Cost, Low-Cost, Habit Shift',
                  },
                },
                required: [
                  'id',
                  'category',
                  'title',
                  'timeWindow',
                  'steps',
                  'directImpact',
                  'healthBenefit',
                  'emissionSavings',
                  'exposureReductionPct',
                  'co2eSavedKgPerDay',
                  'pm25AvoidedMgPerDay',
                  'difficulty',
                ],
              },
            },
          },
          required: [
            'headline',
            'inversionExplanation',
            'bestVentilationWindow',
            'outdoorSafetySummary',
            'communityMultiplierNote',
            'actions',
          ],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new GeminiServiceError('Gemini returned an empty guidance response.', 502);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GeminiServiceError('Gemini returned invalid JSON for guidance.', 502);
  }

  return normalizeGuidancePlan(parsed, modelUsed);
}

export async function askAirQualityAdvisor(
  question: string,
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): Promise<AdvisorAnswer> {
  const ai = getGeminiClient();
  const { systemInstruction, prompt } = buildAdvisorMessages(question, profile, telemetry);

  const { result: response, modelUsed } = await withModelFallback((modelName) =>
    ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction,
        maxOutputTokens: 600,
        ...(modelName === FALLBACK_FAST_MODEL
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            directImpactSummary: { type: Type.STRING },
            quickSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['answer', 'directImpactSummary', 'quickSteps'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new GeminiServiceError('Gemini returned an empty advisor response.', 502);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GeminiServiceError('Gemini returned invalid JSON for advisor.', 502);
  }

  return normalizeAdvisorAnswer(parsed, modelUsed);
}

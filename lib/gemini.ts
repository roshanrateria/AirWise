import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  assessWinterInversionRisk,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
} from './airQuality';
import type { AirQualityTelemetry, GuidancePlan, HouseholdProfile } from './types';

export const FAST_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const FALLBACK_FAST_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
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

function formatReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'The AI service is temporarily busy. Please click Retry in a moment.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Rate limit reached on the AI service. Please wait a few seconds and retry.';
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('GEMINI_API_KEY')) {
    return 'Gemini API key is missing or invalid in server settings.';
  }
  return 'Unable to reach the AI guidance service right now. Please try again.';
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

  throw new Error(formatReadableGeminiError(lastError));
}

export async function generateTailoredGuidance(
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): Promise<GuidancePlan> {
  const ai = getGeminiClient();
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
    throw new Error('Gemini returned an empty guidance response.');
  }

  const parsed = JSON.parse(rawText) as Omit<GuidancePlan, 'modelUsed' | 'generatedAt'>;
  const usedIds = new Set<string>();
  const normalizedActions = (Array.isArray(parsed.actions) ? parsed.actions : []).map((a, idx) => {
    const validCat =
      a.category === 'routine' || a.category === 'indoor' || a.category === 'alternative'
        ? a.category
        : idx < 2
        ? 'routine'
        : idx < 4
        ? 'indoor'
        : 'alternative';
    const validDiff =
      a.difficulty === 'Zero-Cost' || a.difficulty === 'Low-Cost' || a.difficulty === 'Habit Shift'
        ? a.difficulty
        : 'Zero-Cost';

    const baseId =
      a.id && typeof a.id === 'string' && a.id.trim().length > 0
        ? a.id.trim().slice(0, 48)
        : `action-${idx + 1}`;
    const uniqueId = usedIds.has(baseId) ? `${baseId}-${idx + 1}` : baseId;
    usedIds.add(uniqueId);

    return {
      ...a,
      id: uniqueId,
      category: validCat,
      difficulty: validDiff,
      exposureReductionPct: Math.min(60, Math.max(5, Math.round(Number(a.exposureReductionPct) || 15))),
      co2eSavedKgPerDay: Math.min(12, Math.max(0, Math.round((Number(a.co2eSavedKgPerDay) || 0.2) * 10) / 10)),
      pm25AvoidedMgPerDay: Math.min(450, Math.max(0, Math.round(Number(a.pm25AvoidedMgPerDay) || 15))),
    };
  });

  return {
    headline: parsed.headline,
    inversionExplanation: parsed.inversionExplanation,
    bestVentilationWindow: parsed.bestVentilationWindow,
    outdoorSafetySummary: parsed.outdoorSafetySummary,
    communityMultiplierNote: parsed.communityMultiplierNote,
    actions: normalizedActions,
    modelUsed,
    generatedAt: new Date().toISOString(),
  };
}

export interface AdvisorAnswer {
  answer: string;
  directImpactSummary: string;
  quickSteps: string[];
  modelUsed: string;
}

export async function askAirQualityAdvisor(
  question: string,
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
): Promise<AdvisorAnswer> {
  const ai = getGeminiClient();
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
    throw new Error('Gemini returned an empty advisor response.');
  }

  const parsed = JSON.parse(rawText) as Omit<AdvisorAnswer, 'modelUsed'>;
  return {
    answer: parsed.answer,
    directImpactSummary: parsed.directImpactSummary,
    quickSteps: Array.isArray(parsed.quickSteps) ? parsed.quickSteps.slice(0, 4) : [],
    modelUsed,
  };
}

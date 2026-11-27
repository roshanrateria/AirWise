import type {
  AirQualityTelemetry,
  CommuteMode,
  CookingFuel,
  GuidanceAction,
  GuidanceCategory,
  GuidancePlan,
  HeatingType,
  HourlyAirPoint,
  HouseholdProfile,
  SensitiveGroup,
  WindowDraftLevel,
} from './types';

const VALID_SENSITIVE_GROUPS = new Set<SensitiveGroup>([
  'children',
  'elderly',
  'asthma',
  'pregnant',
  'outdoor_worker',
]);

const VALID_COMMUTE_MODES = new Set<CommuteMode>([
  'car_solo',
  'car_ev',
  'transit',
  'bike_walk',
  'wfh',
]);

const VALID_COOKING_FUELS = new Set<CookingFuel>([
  'gas',
  'induction_electric',
  'solid_wood_coal',
]);

const VALID_HEATING_TYPES = new Set<HeatingType>([
  'central_gas',
  'electric_heat_pump',
  'wood_stove',
  'space_heater',
]);

const VALID_DRAFT_LEVELS = new Set<WindowDraftLevel>(['sealed', 'moderate', 'drafty']);
const VALID_CATEGORIES = new Set<GuidanceCategory>(['routine', 'indoor', 'alternative']);

/**
 * Strips ASCII control characters and collapses newlines to harden prompt inputs.
 */
export function sanitizePromptText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates and clamps an untrusted household profile payload.
 */
export function sanitizeHouseholdProfile(input: unknown): HouseholdProfile | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const cityName = sanitizePromptText(obj.cityName, 80);
  const country = sanitizePromptText(obj.country, 80);
  const cityId = sanitizePromptText(obj.cityId, 80) || 'custom';

  const latitude =
    typeof obj.latitude === 'number' && Number.isFinite(obj.latitude) ? obj.latitude : Number.NaN;
  const longitude =
    typeof obj.longitude === 'number' && Number.isFinite(obj.longitude) ? obj.longitude : Number.NaN;

  if (!cityName || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }

  const householdSize =
    typeof obj.householdSize === 'number' && Number.isFinite(obj.householdSize)
      ? Math.min(12, Math.max(1, Math.round(obj.householdSize)))
      : 3;

  const commuteDistanceKm =
    typeof obj.commuteDistanceKm === 'number' && Number.isFinite(obj.commuteDistanceKm)
      ? Math.min(150, Math.max(0, Math.round(obj.commuteDistanceKm)))
      : 10;

  const rawGroups = Array.isArray(obj.sensitiveGroups) ? obj.sensitiveGroups : [];
  const sensitiveGroups = rawGroups.filter(
    (g): g is SensitiveGroup => typeof g === 'string' && VALID_SENSITIVE_GROUPS.has(g as SensitiveGroup)
  );

  const commuteMode: CommuteMode =
    typeof obj.commuteMode === 'string' && VALID_COMMUTE_MODES.has(obj.commuteMode as CommuteMode)
      ? (obj.commuteMode as CommuteMode)
      : 'car_solo';

  const cookingFuel: CookingFuel =
    typeof obj.cookingFuel === 'string' && VALID_COOKING_FUELS.has(obj.cookingFuel as CookingFuel)
      ? (obj.cookingFuel as CookingFuel)
      : 'gas';

  const heatingType: HeatingType =
    typeof obj.heatingType === 'string' && VALID_HEATING_TYPES.has(obj.heatingType as HeatingType)
      ? (obj.heatingType as HeatingType)
      : 'space_heater';

  const windowDraftLevel: WindowDraftLevel =
    typeof obj.windowDraftLevel === 'string' &&
    VALID_DRAFT_LEVELS.has(obj.windowDraftLevel as WindowDraftLevel)
      ? (obj.windowDraftLevel as WindowDraftLevel)
      : 'moderate';

  return {
    cityId,
    cityName,
    country,
    latitude,
    longitude,
    householdSize,
    sensitiveGroups,
    commuteMode,
    commuteDistanceKm,
    cookingFuel,
    heatingType,
    hasHepaPurifier: Boolean(obj.hasHepaPurifier),
    windowDraftLevel,
  };
}

/**
 * Validates and bounds an untrusted air quality telemetry payload.
 */
export function sanitizeTelemetry(input: unknown): AirQualityTelemetry | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const cityName = sanitizePromptText(obj.cityName, 80);
  if (
    !cityName ||
    typeof obj.usAqi !== 'number' ||
    typeof obj.pm25 !== 'number' ||
    !Number.isFinite(obj.usAqi) ||
    !Number.isFinite(obj.pm25)
  ) {
    return null;
  }

  const latitude =
    typeof obj.latitude === 'number' && Number.isFinite(obj.latitude)
      ? Math.max(-90, Math.min(90, obj.latitude))
      : 0;
  const longitude =
    typeof obj.longitude === 'number' && Number.isFinite(obj.longitude)
      ? Math.max(-180, Math.min(180, obj.longitude))
      : 0;

  const rawHourly = Array.isArray(obj.hourly) ? obj.hourly.slice(0, 24) : [];
  const hourly: HourlyAirPoint[] = rawHourly
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => ({
      time: sanitizePromptText(item.time, 32) || `hour-${idx}`,
      hourLabel: sanitizePromptText(item.hourLabel, 12) || `${idx}:00`,
      pm25:
        typeof item.pm25 === 'number' && Number.isFinite(item.pm25)
          ? Math.max(0, Math.min(2000, Math.round(item.pm25 * 10) / 10))
          : 0,
      usAqi:
        typeof item.usAqi === 'number' && Number.isFinite(item.usAqi)
          ? Math.max(0, Math.min(999, Math.round(item.usAqi)))
          : 0,
      no2:
        typeof item.no2 === 'number' && Number.isFinite(item.no2)
          ? Math.max(0, Math.min(2000, Math.round(item.no2)))
          : 0,
    }));

  return {
    cityName,
    country: sanitizePromptText(obj.country, 80),
    latitude,
    longitude,
    usAqi: Math.max(0, Math.min(999, Math.round(obj.usAqi))),
    pm25: Math.max(0, Math.min(2000, Math.round(obj.pm25 * 10) / 10)),
    pm10:
      typeof obj.pm10 === 'number' && Number.isFinite(obj.pm10)
        ? Math.max(0, Math.min(3000, Math.round(obj.pm10 * 10) / 10))
        : 0,
    no2:
      typeof obj.no2 === 'number' && Number.isFinite(obj.no2)
        ? Math.max(0, Math.min(2000, Math.round(obj.no2)))
        : 0,
    o3:
      typeof obj.o3 === 'number' && Number.isFinite(obj.o3)
        ? Math.max(0, Math.min(2000, Math.round(obj.o3)))
        : 0,
    temperatureC:
      typeof obj.temperatureC === 'number' && Number.isFinite(obj.temperatureC)
        ? Math.max(-60, Math.min(60, Math.round(obj.temperatureC * 10) / 10))
        : 10,
    windSpeedKmh:
      typeof obj.windSpeedKmh === 'number' && Number.isFinite(obj.windSpeedKmh)
        ? Math.max(0, Math.min(250, Math.round(obj.windSpeedKmh * 10) / 10))
        : 5,
    humidityPct:
      typeof obj.humidityPct === 'number' && Number.isFinite(obj.humidityPct)
        ? Math.max(0, Math.min(100, Math.round(obj.humidityPct)))
        : 70,
    updatedAt: sanitizePromptText(obj.updatedAt, 40) || new Date().toISOString(),
    source: obj.source === 'open-meteo-live' ? 'open-meteo-live' : 'regional-baseline',
    hourly,
  };
}

/**
 * Validates and sanitizes a persisted GuidancePlan loaded from browser storage or API responses.
 */
export function sanitizeGuidancePlan(input: unknown): GuidancePlan | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const headline = sanitizePromptText(obj.headline, 240);
  if (!headline || !Array.isArray(obj.actions) || obj.actions.length === 0) {
    return null;
  }

  const usedIds = new Set<string>();
  const actions: GuidanceAction[] = obj.actions
    .slice(0, 12)
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .filter((a) => sanitizePromptText(a.title, 120).length > 0)
    .map((a, idx) => {
      const baseId = sanitizePromptText(a.id, 48) || `action-${idx + 1}`;
      const id = usedIds.has(baseId) ? `${baseId}-${idx + 1}` : baseId;
      usedIds.add(id);

      const category: GuidanceCategory =
        typeof a.category === 'string' && VALID_CATEGORIES.has(a.category as GuidanceCategory)
          ? (a.category as GuidanceCategory)
          : 'routine';

      const difficulty: GuidanceAction['difficulty'] =
        a.difficulty === 'Zero-Cost' ||
        a.difficulty === 'Low-Cost' ||
        a.difficulty === 'Habit Shift'
          ? a.difficulty
          : 'Zero-Cost';

      const rawPct = typeof a.exposureReductionPct === 'number' ? a.exposureReductionPct : 15;
      const rawCo2 = typeof a.co2eSavedKgPerDay === 'number' ? a.co2eSavedKgPerDay : 0.2;
      const rawPm = typeof a.pm25AvoidedMgPerDay === 'number' ? a.pm25AvoidedMgPerDay : 15;

      return {
        id,
        category,
        title: sanitizePromptText(a.title, 120),
        timeWindow: sanitizePromptText(a.timeWindow, 60) || 'Today',
        steps: sanitizePromptText(a.steps, 500) || 'Follow recommended timing guidance.',
        directImpact:
          sanitizePromptText(a.directImpact, 400) || 'Reduces household fine-particulate exposure.',
        healthBenefit:
          sanitizePromptText(a.healthBenefit, 400) ||
          'Supports respiratory protection during smog peaks.',
        emissionSavings: sanitizePromptText(a.emissionSavings, 400) || 'Cuts daily emissions.',
        exposureReductionPct: Math.min(60, Math.max(0, Math.round(Number.isFinite(rawPct) ? rawPct : 15))),
        co2eSavedKgPerDay: Math.min(
          12,
          Math.max(0, Math.round((Number.isFinite(rawCo2) ? rawCo2 : 0.2) * 10) / 10)
        ),
        pm25AvoidedMgPerDay: Math.min(450, Math.max(0, Math.round(Number.isFinite(rawPm) ? rawPm : 15))),
        difficulty,
      };
    });

  if (actions.length === 0) return null;

  return {
    headline,
    inversionExplanation: sanitizePromptText(obj.inversionExplanation, 500),
    bestVentilationWindow: sanitizePromptText(obj.bestVentilationWindow, 500),
    outdoorSafetySummary: sanitizePromptText(obj.outdoorSafetySummary, 500),
    communityMultiplierNote: sanitizePromptText(obj.communityMultiplierNote, 500),
    actions,
    modelUsed: sanitizePromptText(obj.modelUsed, 64) || 'gemini-3.1-flash-lite',
    generatedAt: sanitizePromptText(obj.generatedAt, 40) || '2026-11-27T08:00:00.000Z',
  };
}

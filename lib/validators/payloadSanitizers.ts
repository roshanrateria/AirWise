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
} from '../types';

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

function clampNumber(value: unknown, min: number, max: number, fallback: number, decimals = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(min, Math.min(max, value));
  if (decimals <= 0) return Math.round(clamped);
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

/**
 * Validates and clamps a city search query string (2..80 chars).
 */
export function validateSearchQuery(rawQuery: string | null): string | null {
  if (rawQuery === null) return null;
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return null;
  return trimmed;
}

/**
 * Parses and validates geographic coordinates within WGS84 bounds.
 */
export function validateCoordinates(
  latRaw: string | null,
  lonRaw: string | null
): { lat: number; lon: number } | null {
  const lat = Number.parseFloat(latRaw ?? '');
  const lon = Number.parseFloat(lonRaw ?? '');
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || latitudeOutOfBounds(lat) || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function latitudeOutOfBounds(lat: number): boolean {
  return lat < -90 || lat > 90;
}

/**
 * Validates and sanitizes a HouseholdProfile payload from API requests or localStorage.
 */
export function sanitizeHouseholdProfile(input: unknown): HouseholdProfile | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const cityName = typeof obj.cityName === 'string' ? obj.cityName.trim().slice(0, 80) : '';
  const country = typeof obj.country === 'string' ? obj.country.trim().slice(0, 80) : '';
  const cityId = typeof obj.cityId === 'string' ? obj.cityId.trim().slice(0, 80) : 'custom';

  const latitude =
    typeof obj.latitude === 'number' && Number.isFinite(obj.latitude) ? obj.latitude : NaN;
  const longitude =
    typeof obj.longitude === 'number' && Number.isFinite(obj.longitude) ? obj.longitude : NaN;

  if (!cityName || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }

  const rawGroups = Array.isArray(obj.sensitiveGroups) ? obj.sensitiveGroups : [];
  const sensitiveGroups = rawGroups.filter(
    (g): g is SensitiveGroup =>
      typeof g === 'string' && VALID_SENSITIVE_GROUPS.has(g as SensitiveGroup)
  );

  return {
    cityId,
    cityName,
    country,
    latitude,
    longitude,
    householdSize: clampNumber(obj.householdSize, 1, 12, 3),
    sensitiveGroups,
    commuteMode:
      typeof obj.commuteMode === 'string' && VALID_COMMUTE_MODES.has(obj.commuteMode as CommuteMode)
        ? (obj.commuteMode as CommuteMode)
        : 'car_solo',
    commuteDistanceKm: clampNumber(obj.commuteDistanceKm, 0, 150, 10),
    cookingFuel:
      typeof obj.cookingFuel === 'string' && VALID_COOKING_FUELS.has(obj.cookingFuel as CookingFuel)
        ? (obj.cookingFuel as CookingFuel)
        : 'gas',
    heatingType:
      typeof obj.heatingType === 'string' && VALID_HEATING_TYPES.has(obj.heatingType as HeatingType)
        ? (obj.heatingType as HeatingType)
        : 'space_heater',
    hasHepaPurifier: Boolean(obj.hasHepaPurifier),
    windowDraftLevel:
      typeof obj.windowDraftLevel === 'string' &&
      VALID_DRAFT_LEVELS.has(obj.windowDraftLevel as WindowDraftLevel)
        ? (obj.windowDraftLevel as WindowDraftLevel)
        : 'moderate',
  };
}

/**
 * Validates and bounds an AirQualityTelemetry payload from client requests.
 */
export function sanitizeTelemetry(input: unknown): AirQualityTelemetry | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const cityName = typeof obj.cityName === 'string' ? obj.cityName.trim().slice(0, 80) : '';
  if (
    !cityName ||
    typeof obj.usAqi !== 'number' ||
    typeof obj.pm25 !== 'number' ||
    !Number.isFinite(obj.usAqi) ||
    !Number.isFinite(obj.pm25)
  ) {
    return null;
  }

  const rawHourly = Array.isArray(obj.hourly) ? obj.hourly.slice(0, 24) : [];
  const hourly: HourlyAirPoint[] = rawHourly
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => ({
      time: typeof item.time === 'string' ? item.time.slice(0, 32) : `hour-${idx}`,
      hourLabel: typeof item.hourLabel === 'string' ? item.hourLabel.slice(0, 12) : `${idx}:00`,
      pm25: clampNumber(item.pm25, 0, 2000, 0, 1),
      usAqi: clampNumber(item.usAqi, 0, 999, 0),
      no2: clampNumber(item.no2, 0, 2000, 0),
    }));

  return {
    cityName,
    country: typeof obj.country === 'string' ? obj.country.trim().slice(0, 80) : '',
    latitude: clampNumber(obj.latitude, -90, 90, 0, 4),
    longitude: clampNumber(obj.longitude, -180, 180, 0, 4),
    usAqi: clampNumber(obj.usAqi, 0, 999, 0),
    pm25: clampNumber(obj.pm25, 0, 2000, 0, 1),
    pm10: clampNumber(obj.pm10, 0, 3000, 0, 1),
    no2: clampNumber(obj.no2, 0, 2000, 0),
    o3: clampNumber(obj.o3, 0, 2000, 0),
    temperatureC: clampNumber(obj.temperatureC, -60, 60, 10, 1),
    windSpeedKmh: clampNumber(obj.windSpeedKmh, 0, 250, 5, 1),
    humidityPct: clampNumber(obj.humidityPct, 0, 100, 70),
    updatedAt:
      typeof obj.updatedAt === 'string' ? obj.updatedAt.slice(0, 40) : new Date().toISOString(),
    source: obj.source === 'open-meteo-live' ? 'open-meteo-live' : 'regional-baseline',
    hourly,
  };
}

/**
 * Validates and sanitizes a persisted GuidancePlan loaded from browser storage.
 */
export function sanitizeGuidancePlan(input: unknown): GuidancePlan | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  if (
    typeof obj.headline !== 'string' ||
    !obj.headline.trim() ||
    !Array.isArray(obj.actions) ||
    obj.actions.length === 0
  ) {
    return null;
  }

  const usedIds = new Set<string>();
  const actions: GuidanceAction[] = obj.actions
    .slice(0, 12)
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .filter((a) => typeof a.title === 'string' && a.title.trim().length > 0)
    .map((a, idx) => {
      const baseId =
        typeof a.id === 'string' && a.id.trim().length > 0
          ? a.id.trim().slice(0, 48)
          : `action-${idx + 1}`;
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

      return {
        id,
        category,
        title: (a.title as string).trim().slice(0, 120),
        timeWindow:
          typeof a.timeWindow === 'string' && a.timeWindow.trim()
            ? a.timeWindow.trim().slice(0, 60)
            : 'Today',
        steps:
          typeof a.steps === 'string' && a.steps.trim()
            ? a.steps.trim().slice(0, 500)
            : 'Follow recommended timing guidance.',
        directImpact:
          typeof a.directImpact === 'string' && a.directImpact.trim()
            ? a.directImpact.trim().slice(0, 400)
            : 'Reduces household fine-particulate exposure.',
        healthBenefit:
          typeof a.healthBenefit === 'string' && a.healthBenefit.trim()
            ? a.healthBenefit.trim().slice(0, 400)
            : 'Supports respiratory protection during smog peaks.',
        emissionSavings:
          typeof a.emissionSavings === 'string' && a.emissionSavings.trim()
            ? a.emissionSavings.trim().slice(0, 400)
            : 'Cuts daily emissions.',
        exposureReductionPct: clampNumber(a.exposureReductionPct, 0, 60, 15),
        co2eSavedKgPerDay: clampNumber(a.co2eSavedKgPerDay, 0, 12, 0.2, 1),
        pm25AvoidedMgPerDay: clampNumber(a.pm25AvoidedMgPerDay, 0, 450, 15),
        difficulty,
      };
    });

  if (actions.length === 0) return null;

  return {
    headline: obj.headline.trim().slice(0, 240),
    inversionExplanation:
      typeof obj.inversionExplanation === 'string' ? obj.inversionExplanation.trim().slice(0, 500) : '',
    bestVentilationWindow:
      typeof obj.bestVentilationWindow === 'string' ? obj.bestVentilationWindow.trim().slice(0, 500) : '',
    outdoorSafetySummary:
      typeof obj.outdoorSafetySummary === 'string' ? obj.outdoorSafetySummary.trim().slice(0, 500) : '',
    communityMultiplierNote:
      typeof obj.communityMultiplierNote === 'string'
        ? obj.communityMultiplierNote.trim().slice(0, 500)
        : '',
    actions,
    modelUsed:
      typeof obj.modelUsed === 'string' && obj.modelUsed.trim()
        ? obj.modelUsed.trim().slice(0, 64)
        : 'gemini-3.1-flash-lite',
    generatedAt:
      typeof obj.generatedAt === 'string' && obj.generatedAt.trim()
        ? obj.generatedAt.trim().slice(0, 40)
        : '2026-11-27T08:00:00.000Z',
  };
}

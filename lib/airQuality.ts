import type {
  AirQualityTelemetry,
  AqiClassification,
  CommuteMode,
  CookingFuel,
  GuidanceAction,
  GuidanceCategory,
  GuidancePlan,
  HeatingType,
  HourlyAirPoint,
  HouseholdProfile,
  ImpactSummary,
  InversionAssessment,
  SensitiveGroup,
  VentilationWindow,
  WindowDraftLevel,
} from './types';

export function classifyUsAqi(aqi: number): AqiClassification {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, Math.round(aqi)) : 0;

  if (safeAqi <= 50) {
    return {
      level: 'good',
      label: 'Good',
      guidanceSummary: 'Air quality is clean. Ideal window for natural cross-ventilation and outdoor activity.',
      textClass: 'text-emerald-800',
      surfaceClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      accentHex: '#047857',
    };
  }
  if (safeAqi <= 100) {
    return {
      level: 'moderate',
      label: 'Moderate',
      guidanceSummary: 'Acceptable for most people; sensitive individuals should avoid prolonged roadside exertion.',
      textClass: 'text-amber-800',
      surfaceClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      accentHex: '#B45309',
    };
  }
  if (safeAqi <= 150) {
    return {
      level: 'sensitive',
      label: 'Unhealthy for Sensitive Groups',
      guidanceSummary: 'Children, older adults, and people with asthma should limit outdoor exercise and filter indoor air.',
      textClass: 'text-orange-900',
      surfaceClass: 'bg-orange-50',
      borderClass: 'border-orange-200',
      accentHex: '#C2410C',
    };
  }
  if (safeAqi <= 200) {
    return {
      level: 'unhealthy',
      label: 'Unhealthy',
      guidanceSummary: 'Everyone experiences health effects. Keep windows sealed during peak hours and run HEPA filtration.',
      textClass: 'text-rose-900',
      surfaceClass: 'bg-rose-50',
      borderClass: 'border-rose-200',
      accentHex: '#BE123C',
    };
  }
  if (safeAqi <= 300) {
    return {
      level: 'very_unhealthy',
      label: 'Very Unhealthy',
      guidanceSummary: 'Health alert: avoid outdoor exertion, wear fitted N95/FFP2 masks outside, and create a clean-air room.',
      textClass: 'text-fuchsia-950',
      surfaceClass: 'bg-fuchsia-50',
      borderClass: 'border-fuchsia-200',
      accentHex: '#86198F',
    };
  }
  return {
    level: 'hazardous',
    label: 'Hazardous',
    guidanceSummary: 'Emergency smog conditions. Stay indoors with continuous filtration and eliminate all indoor combustion.',
    textClass: 'text-red-950',
    surfaceClass: 'bg-red-50',
    borderClass: 'border-red-300',
    accentHex: '#991B1B',
  };
}

export function assessWinterInversionRisk(
  temperatureC: number,
  windSpeedKmh: number,
  pm25: number
): InversionAssessment {
  let score = 0;

  if (windSpeedKmh <= 5) score += 45;
  else if (windSpeedKmh <= 10) score += 28;
  else if (windSpeedKmh <= 16) score += 12;

  if (temperatureC <= 5) score += 25;
  else if (temperatureC <= 14) score += 15;
  else score += 5;

  if (pm25 >= 100) score += 30;
  else if (pm25 >= 35) score += 20;
  else if (pm25 >= 15) score += 10;

  const clampedScore = Math.min(100, Math.max(0, score));

  const tempDesc =
    temperatureC <= 10
      ? `cold surface air (${temperatureC.toFixed(1)}°C)`
      : `weak vertical mixing (${temperatureC.toFixed(1)}°C)`;

  if (clampedScore >= 70) {
    return {
      riskLevel: 'High',
      score: clampedScore,
      reason: `Calm winds (${windSpeedKmh.toFixed(1)} km/h) and ${tempDesc} are trapping fine particulates near street level.`,
    };
  }
  if (clampedScore >= 40) {
    return {
      riskLevel: 'Moderate',
      score: clampedScore,
      reason: `Light airflow (${windSpeedKmh.toFixed(1)} km/h) slows pollutant dispersion; morning and late-evening accumulation is likely.`,
    };
  }
  return {
    riskLevel: 'Low',
    score: clampedScore,
    reason: `Steady mixing winds (${windSpeedKmh.toFixed(1)} km/h) are actively dispersing ground-level emissions.`,
  };
}

export function findBestVentilationWindow(hourly: HourlyAirPoint[]): VentilationWindow {
  if (!hourly || hourly.length === 0) {
    return {
      startLabel: '1 PM',
      endLabel: '3 PM',
      avgPm25: 0,
      avgAqi: 0,
      advice: 'Mid-afternoon typically offers the strongest vertical mixing; check local readings before opening windows.',
    };
  }

  if (hourly.length === 1) {
    return {
      startLabel: hourly[0].hourLabel,
      endLabel: hourly[0].hourLabel,
      avgPm25: hourly[0].pm25,
      avgAqi: hourly[0].usAqi,
      advice: `Lowest hourly PM2.5 (${hourly[0].pm25.toFixed(1)} µg/m³) occurs around ${hourly[0].hourLabel}.`,
    };
  }

  let bestIdx = 0;
  let lowestAvgPm25 = Infinity;

  for (let i = 0; i < hourly.length - 1; i++) {
    const avgPm = (hourly[i].pm25 + hourly[i + 1].pm25) / 2;
    if (avgPm < lowestAvgPm25) {
      lowestAvgPm25 = avgPm;
      bestIdx = i;
    }
  }

  const first = hourly[bestIdx];
  const second = hourly[bestIdx + 1];
  const avgPm25 = Math.round(((first.pm25 + second.pm25) / 2) * 10) / 10;
  const avgAqi = Math.round((first.usAqi + second.usAqi) / 2);

  let advice = `Air out rooms briefly for 15 minutes between ${first.hourLabel} and ${second.hourLabel} when outdoor PM2.5 dips to ${avgPm25} µg/m³.`;
  if (avgPm25 > 90) {
    advice = `Outdoor PM2.5 stays high all day (minimum ${avgPm25} µg/m³ around ${first.hourLabel}–${second.hourLabel}). Keep windows closed and rely on indoor HEPA filtration.`;
  }

  return {
    startLabel: first.hourLabel,
    endLabel: second.hourLabel,
    avgPm25,
    avgAqi,
    advice,
  };
}

export function estimateIndoorPm25(outdoorPm25: number, profile: HouseholdProfile): number {
  const safeOutdoor = Math.max(0, outdoorPm25);

  const infiltrationFactorByDraft: Record<WindowDraftLevel, number> = {
    sealed: 0.42,
    moderate: 0.62,
    drafty: 0.8,
  };

  const cookingSpikeByFuel: Record<CookingFuel, number> = {
    induction_electric: 3,
    gas: 14,
    solid_wood_coal: 42,
  };

  const heatingSpikeByType: Record<HeatingType, number> = {
    electric_heat_pump: 0,
    space_heater: 2,
    central_gas: 5,
    wood_stove: 28,
  };

  const rawIndoor =
    safeOutdoor * infiltrationFactorByDraft[profile.windowDraftLevel] +
    cookingSpikeByFuel[profile.cookingFuel] +
    heatingSpikeByType[profile.heatingType];

  const purifierMultiplier = profile.hasHepaPurifier ? 0.48 : 1.0;
  return Math.round(rawIndoor * purifierMultiplier * 10) / 10;
}

export function calculateHouseholdImpact(
  actions: GuidanceAction[],
  checkedIds: string[],
  outdoorPm25: number,
  profile: HouseholdProfile
): ImpactSummary {
  const checkedSet = new Set(checkedIds);
  const completedActions = actions.filter((a) => checkedSet.has(a.id));

  // Diminishing-returns multiplicative exposure reduction capped at 85%
  let remainingExposureFraction = 1.0;
  let totalCo2e = 0;
  let totalPm25Mg = 0;

  for (const action of completedActions) {
    const pct = Math.min(60, Math.max(0, action.exposureReductionPct)) / 100;
    remainingExposureFraction *= 1 - pct;
    totalCo2e += Math.max(0, action.co2eSavedKgPerDay);
    totalPm25Mg += Math.max(0, action.pm25AvoidedMgPerDay);
  }

  // Scale household-wide indoor actions lightly with household size for collective protection context
  const exposureReductionPct = Math.min(85, Math.round((1 - remainingExposureFraction) * 100));
  const baselineIndoor = estimateIndoorPm25(outdoorPm25, profile);
  const protectedIndoor = Math.round(baselineIndoor * (1 - exposureReductionPct / 100) * 10) / 10;

  const roundedDailyCo2e = Math.round(totalCo2e * 10) / 10;
  const monthlyCo2e = Math.round(roundedDailyCo2e * 30 * 10) / 10;
  const roundedPm25Mg = Math.round(totalPm25Mg);
  const communityTenHouseholdCo2eKgMonth = Math.round(monthlyCo2e * 10);

  return {
    completedCount: completedActions.length,
    totalActionsCount: actions.length,
    indoorExposureReductionPct: exposureReductionPct,
    estimatedBaselineIndoorPm25: baselineIndoor,
    estimatedProtectedIndoorPm25: protectedIndoor,
    co2eSavedKgPerDay: roundedDailyCo2e,
    co2eSavedKgPerMonth: monthlyCo2e,
    pm25AvoidedMgPerDay: roundedPm25Mg,
    communityTenHouseholdCo2eKgMonth,
  };
}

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

export function sanitizeHouseholdProfile(input: unknown): HouseholdProfile | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;

  const cityName = typeof obj.cityName === 'string' ? obj.cityName.trim().slice(0, 80) : '';
  const country = typeof obj.country === 'string' ? obj.country.trim().slice(0, 80) : '';
  const cityId = typeof obj.cityId === 'string' ? obj.cityId.trim().slice(0, 80) : 'custom';

  const latitude = typeof obj.latitude === 'number' && Number.isFinite(obj.latitude) ? obj.latitude : NaN;
  const longitude = typeof obj.longitude === 'number' && Number.isFinite(obj.longitude) ? obj.longitude : NaN;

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

  const hasHepaPurifier = Boolean(obj.hasHepaPurifier);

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
    hasHepaPurifier,
    windowDraftLevel,
  };
}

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
      time: typeof item.time === 'string' ? item.time.slice(0, 32) : `hour-${idx}`,
      hourLabel: typeof item.hourLabel === 'string' ? item.hourLabel.slice(0, 12) : `${idx}:00`,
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
    country: typeof obj.country === 'string' ? obj.country.trim().slice(0, 80) : '',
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
    updatedAt:
      typeof obj.updatedAt === 'string' ? obj.updatedAt.slice(0, 40) : new Date().toISOString(),
    source: obj.source === 'open-meteo-live' ? 'open-meteo-live' : 'regional-baseline',
    hourly,
  };
}

const VALID_CATEGORIES = new Set<GuidanceCategory>(['routine', 'indoor', 'alternative']);

/**
 * Validates and sanitizes a persisted GuidancePlan loaded from browser storage or external payloads.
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

      const rawPct = typeof a.exposureReductionPct === 'number' ? a.exposureReductionPct : 15;
      const rawCo2 = typeof a.co2eSavedKgPerDay === 'number' ? a.co2eSavedKgPerDay : 0.2;
      const rawPm = typeof a.pm25AvoidedMgPerDay === 'number' ? a.pm25AvoidedMgPerDay : 15;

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
        exposureReductionPct: Math.min(60, Math.max(0, Math.round(Number.isFinite(rawPct) ? rawPct : 15))),
        co2eSavedKgPerDay: Math.min(12, Math.max(0, Math.round((Number.isFinite(rawCo2) ? rawCo2 : 0.2) * 10) / 10)),
        pm25AvoidedMgPerDay: Math.min(450, Math.max(0, Math.round(Number.isFinite(rawPm) ? rawPm : 15))),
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



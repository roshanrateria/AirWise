import type {
  AirQualityTelemetry,
  AqiClassification,
  CookingFuel,
  GuidanceAction,
  HeatingType,
  HourlyAirPoint,
  HouseholdProfile,
  ImpactSummary,
  InversionAssessment,
  VentilationWindow,
  WindowDraftLevel,
} from '../types';

/**
 * Classifies a numeric US EPA AQI score into standardized health tiers,
 * contrast-safe Tailwind tokens, and actionable summary guidance.
 */
export function classifyUsAqi(aqi: number): AqiClassification {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, Math.round(aqi)) : 0;

  if (safeAqi <= 50) {
    return {
      level: 'good',
      label: 'Good',
      guidanceSummary:
        'Air quality is clean. Ideal window for natural cross-ventilation and outdoor activity.',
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
      guidanceSummary:
        'Acceptable for most people; sensitive individuals should avoid prolonged roadside exertion.',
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
      guidanceSummary:
        'Children, older adults, and people with asthma should limit outdoor exercise and filter indoor air.',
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
      guidanceSummary:
        'Everyone experiences health effects. Keep windows sealed during peak hours and run HEPA filtration.',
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
      guidanceSummary:
        'Health alert: avoid outdoor exertion, wear fitted N95/FFP2 masks outside, and create a clean-air room.',
      textClass: 'text-fuchsia-950',
      surfaceClass: 'bg-fuchsia-50',
      borderClass: 'border-fuchsia-200',
      accentHex: '#86198F',
    };
  }
  return {
    level: 'hazardous',
    label: 'Hazardous',
    guidanceSummary:
      'Emergency smog conditions. Stay indoors with continuous filtration and eliminate all indoor combustion.',
    textClass: 'text-red-950',
    surfaceClass: 'bg-red-50',
    borderClass: 'border-red-300',
    accentHex: '#991B1B',
  };
}

/**
 * Computes winter thermal inversion trapping risk (0–100) from wind speed,
 * surface temperature, and fine particulate concentration.
 */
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

/**
 * Slides a 2-hour window across the 24-hour forecast to locate the lowest
 * PM2.5 interval for brief cross-ventilation (or recommends staying sealed above 90 µg/m³).
 */
export function findBestVentilationWindow(hourly: HourlyAirPoint[]): VentilationWindow {
  if (!hourly || hourly.length === 0) {
    return {
      startLabel: '1 PM',
      endLabel: '3 PM',
      avgPm25: 0,
      avgAqi: 0,
      advice:
        'Mid-afternoon typically offers the strongest vertical mixing; check local readings before opening windows.',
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

  const advice =
    avgPm25 > 90
      ? `Outdoor PM2.5 stays high all day (minimum ${avgPm25} µg/m³ around ${first.hourLabel}–${second.hourLabel}). Keep windows closed and rely on indoor HEPA filtration.`
      : `Air out rooms briefly for 15 minutes between ${first.hourLabel} and ${second.hourLabel} when outdoor PM2.5 dips to ${avgPm25} µg/m³.`;

  return {
    startLabel: first.hourLabel,
    endLabel: second.hourLabel,
    avgPm25,
    avgAqi,
    advice,
  };
}

const INFILTRATION_BY_DRAFT: Record<WindowDraftLevel, number> = {
  sealed: 0.42,
  moderate: 0.62,
  drafty: 0.8,
};

const COOKING_SPIKE_BY_FUEL: Record<CookingFuel, number> = {
  induction_electric: 3,
  gas: 14,
  solid_wood_coal: 42,
};

const HEATING_SPIKE_BY_TYPE: Record<HeatingType, number> = {
  electric_heat_pump: 0,
  space_heater: 2,
  central_gas: 5,
  wood_stove: 28,
};

/**
 * Estimates indoor PM2.5 (µg/m³) from outdoor infiltration, window sealing,
 * indoor cooking/heating combustion, and HEPA filtration attenuation.
 */
export function estimateIndoorPm25(outdoorPm25: number, profile: HouseholdProfile): number {
  const safeOutdoor = Math.max(0, outdoorPm25);
  const rawIndoor =
    safeOutdoor * INFILTRATION_BY_DRAFT[profile.windowDraftLevel] +
    COOKING_SPIKE_BY_FUEL[profile.cookingFuel] +
    HEATING_SPIKE_BY_TYPE[profile.heatingType];

  const purifierMultiplier = profile.hasHepaPurifier ? 0.48 : 1.0;
  return Math.round(rawIndoor * purifierMultiplier * 10) / 10;
}

/**
 * Aggregates committed actions into household indoor exposure reduction
 * (diminishing-returns multiplicative model capped at 85%), CO₂e avoided,
 * local PM2.5 prevented, and a 10-household block multiplier.
 */
export function calculateHouseholdImpact(
  actions: GuidanceAction[],
  checkedIds: string[],
  outdoorPm25: number,
  profile: HouseholdProfile
): ImpactSummary {
  const checkedSet = new Set(checkedIds);
  const completedActions = actions.filter((a) => checkedSet.has(a.id));

  let remainingExposureFraction = 1.0;
  let totalCo2e = 0;
  let totalPm25Mg = 0;

  for (const action of completedActions) {
    const pct = Math.min(60, Math.max(0, action.exposureReductionPct)) / 100;
    remainingExposureFraction *= 1 - pct;
    totalCo2e += Math.max(0, action.co2eSavedKgPerDay);
    totalPm25Mg += Math.max(0, action.pm25AvoidedMgPerDay);
  }

  const exposureReductionPct = Math.min(85, Math.round((1 - remainingExposureFraction) * 100));
  const baselineIndoor = estimateIndoorPm25(outdoorPm25, profile);
  const protectedIndoor =
    Math.round(baselineIndoor * (1 - exposureReductionPct / 100) * 10) / 10;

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

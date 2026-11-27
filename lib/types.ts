export type SensitiveGroup =
  | 'children'
  | 'elderly'
  | 'asthma'
  | 'pregnant'
  | 'outdoor_worker';

export type CommuteMode =
  | 'car_solo'
  | 'car_ev'
  | 'transit'
  | 'bike_walk'
  | 'wfh';

export type CookingFuel = 'gas' | 'induction_electric' | 'solid_wood_coal';

export type HeatingType =
  | 'central_gas'
  | 'electric_heat_pump'
  | 'wood_stove'
  | 'space_heater';

export type WindowDraftLevel = 'sealed' | 'moderate' | 'drafty';

export interface HouseholdProfile {
  cityId: string;
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
  householdSize: number;
  sensitiveGroups: SensitiveGroup[];
  commuteMode: CommuteMode;
  commuteDistanceKm: number;
  cookingFuel: CookingFuel;
  heatingType: HeatingType;
  hasHepaPurifier: boolean;
  windowDraftLevel: WindowDraftLevel;
}

export interface HourlyAirPoint {
  time: string;
  hourLabel: string;
  pm25: number;
  usAqi: number;
  no2: number;
}

export interface AirQualityTelemetry {
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  temperatureC: number;
  windSpeedKmh: number;
  humidityPct: number;
  updatedAt: string;
  source: 'open-meteo-live' | 'regional-baseline';
  hourly: HourlyAirPoint[];
}

export type GuidanceCategory = 'routine' | 'indoor' | 'alternative';

export interface GuidanceAction {
  id: string;
  category: GuidanceCategory;
  title: string;
  timeWindow: string;
  steps: string;
  directImpact: string;
  healthBenefit: string;
  emissionSavings: string;
  exposureReductionPct: number;
  co2eSavedKgPerDay: number;
  pm25AvoidedMgPerDay: number;
  difficulty: 'Zero-Cost' | 'Low-Cost' | 'Habit Shift';
}

export interface GuidancePlan {
  headline: string;
  inversionExplanation: string;
  bestVentilationWindow: string;
  outdoorSafetySummary: string;
  actions: GuidanceAction[];
  communityMultiplierNote: string;
  modelUsed: string;
  generatedAt: string;
}

export interface CityPreset {
  id: string;
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
  winterNote: string;
  baselineTelemetry: Omit<AirQualityTelemetry, 'updatedAt' | 'source'>;
}

export interface AqiClassification {
  level: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous';
  label: string;
  guidanceSummary: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  accentHex: string;
}

export interface InversionAssessment {
  riskLevel: 'High' | 'Moderate' | 'Low';
  score: number;
  reason: string;
}

export interface VentilationWindow {
  startLabel: string;
  endLabel: string;
  avgPm25: number;
  avgAqi: number;
  advice: string;
}

export interface ImpactSummary {
  completedCount: number;
  totalActionsCount: number;
  indoorExposureReductionPct: number;
  estimatedBaselineIndoorPm25: number;
  estimatedProtectedIndoorPm25: number;
  co2eSavedKgPerDay: number;
  co2eSavedKgPerMonth: number;
  pm25AvoidedMgPerDay: number;
  communityTenHouseholdCo2eKgMonth: number;
}

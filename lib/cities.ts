import type { CityPreset, HourlyAirPoint, HouseholdProfile } from './types';

function makeWinterDiurnalCurve(
  peakMorningPm25: number,
  middayDipPm25: number,
  eveningPeakPm25: number,
  peakAqi: number,
  middayAqi: number,
  baseNo2: number
): HourlyAirPoint[] {
  const weights = [
    0.88, 0.92, 0.95, 0.98, 1.0, 0.96, // 00-05
    0.92, 0.85, 0.78, 0.68, 0.54, 0.44, // 06-11
    0.38, 0.35, 0.36, 0.42, 0.56, 0.72, // 12-17
    0.86, 0.96, 1.04, 1.02, 0.96, 0.91, // 18-23
  ];

  return weights.map((w, idx) => {
    const hourStr = idx.toString().padStart(2, '0');
    const ratio = Math.max(0, Math.min(1, (w - 0.35) / (1.04 - 0.35)));
    const targetPeak = idx >= 16 ? eveningPeakPm25 : peakMorningPm25;
    const pm = Math.round((middayDipPm25 + ratio * (targetPeak - middayDipPm25)) * 10) / 10;

    const aqi = Math.round(middayAqi + ratio * (peakAqi - middayAqi));
    const no2 = Math.round(baseNo2 * (0.65 + w * 0.5));
    const suffix = idx < 12 ? 'AM' : 'PM';
    const hour12 = idx % 12 === 0 ? 12 : idx % 12;

    return {
      time: `2026-11-27T${hourStr}:00`,
      hourLabel: `${hour12} ${suffix}`,
      pm25: pm,
      usAqi: aqi,
      no2,
    };
  });
}

export const CITY_PRESETS: CityPreset[] = [
  {
    id: 'delhi',
    cityName: 'New Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    winterNote: 'Indo-Gangetic plain winter thermal inversion with trapped traffic and biomass smoke.',
    baselineTelemetry: {
      cityName: 'New Delhi',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
      usAqi: 248,
      pm25: 178.4,
      pm10: 294.0,
      no2: 68,
      o3: 34,
      temperatureC: 11.4,
      windSpeedKmh: 4.2,
      humidityPct: 78,
      hourly: makeWinterDiurnalCurve(195, 118, 210, 260, 184, 68),
    },
  },
  {
    id: 'lahore',
    cityName: 'Lahore',
    country: 'Pakistan',
    latitude: 31.5204,
    longitude: 74.3587,
    winterNote: 'Dense low-altitude winter haze trapped by calm winds and regional stubble & diesel emissions.',
    baselineTelemetry: {
      cityName: 'Lahore',
      country: 'Pakistan',
      latitude: 31.5204,
      longitude: 74.3587,
      usAqi: 274,
      pm25: 204.6,
      pm10: 312.0,
      no2: 72,
      o3: 29,
      temperatureC: 10.2,
      windSpeedKmh: 3.6,
      humidityPct: 81,
      hourly: makeWinterDiurnalCurve(218, 134, 232, 282, 196, 72),
    },
  },
  {
    id: 'salt-lake-city',
    cityName: 'Salt Lake City',
    country: 'United States',
    latitude: 40.7608,
    longitude: -111.891,
    winterNote: 'Mountain basin cold-air pool inversion trapping valley vehicle and heating exhaust.',
    baselineTelemetry: {
      cityName: 'Salt Lake City',
      country: 'United States',
      latitude: 40.7608,
      longitude: -111.891,
      usAqi: 138,
      pm25: 50.6,
      pm10: 74.2,
      no2: 49,
      o3: 38,
      temperatureC: -1.8,
      windSpeedKmh: 5.1,
      humidityPct: 72,
      hourly: makeWinterDiurnalCurve(58, 32, 62, 152, 93, 49),
    },
  },
  {
    id: 'krakow',
    cityName: 'Kraków',
    country: 'Poland',
    latitude: 50.0647,
    longitude: 19.945,
    winterNote: 'Vistula river valley winter inversion amplified by residential heating and calm frost nights.',
    baselineTelemetry: {
      cityName: 'Kraków',
      country: 'Poland',
      latitude: 50.0647,
      longitude: 19.945,
      usAqi: 162,
      pm25: 76.2,
      pm10: 112.5,
      no2: 52,
      o3: 26,
      temperatureC: 0.6,
      windSpeedKmh: 6.4,
      humidityPct: 84,
      hourly: makeWinterDiurnalCurve(82, 46, 94, 170, 127, 52),
    },
  },
  {
    id: 'london',
    cityName: 'London',
    country: 'United Kingdom',
    latitude: 51.5074,
    longitude: -0.1278,
    winterNote: 'Anticyclonic winter chill with localized roadside NO₂ and evening domestic wood-burning spikes.',
    baselineTelemetry: {
      cityName: 'London',
      country: 'United Kingdom',
      latitude: 51.5074,
      longitude: -0.1278,
      usAqi: 78,
      pm25: 24.8,
      pm10: 38.4,
      no2: 44,
      o3: 41,
      temperatureC: 5.2,
      windSpeedKmh: 9.8,
      humidityPct: 79,
      hourly: makeWinterDiurnalCurve(28, 16, 31, 84, 59, 44),
    },
  },
];

export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  cityId: 'delhi',
  cityName: 'New Delhi',
  country: 'India',
  latitude: 28.6139,
  longitude: 77.209,
  householdSize: 4,
  sensitiveGroups: ['children', 'asthma'],
  commuteMode: 'car_solo',
  commuteDistanceKm: 14,
  cookingFuel: 'gas',
  heatingType: 'space_heater',
  hasHepaPurifier: false,
  windowDraftLevel: 'moderate',
};

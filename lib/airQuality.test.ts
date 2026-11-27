import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessWinterInversionRisk,
  calculateHouseholdImpact,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
  sanitizeHouseholdProfile,
  sanitizeTelemetry,
} from './airQuality';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from './cities';
import type { GuidanceAction } from './types';

test('classifyUsAqi maps standard US EPA tiers accurately and handles invalid numbers safely', () => {
  assert.equal(classifyUsAqi(35).level, 'good');
  assert.equal(classifyUsAqi(88).level, 'moderate');
  assert.equal(classifyUsAqi(138).level, 'sensitive');
  assert.equal(classifyUsAqi(175).level, 'unhealthy');
  assert.equal(classifyUsAqi(248).level, 'very_unhealthy');
  assert.equal(classifyUsAqi(340).level, 'hazardous');
  assert.equal(classifyUsAqi(-15).level, 'good');
  assert.equal(classifyUsAqi(Number.NaN).level, 'good');
});

test('assessWinterInversionRisk detects high inversion risk on cold calm smoggy days', () => {
  const high = assessWinterInversionRisk(2.0, 3.5, 165);
  assert.equal(high.riskLevel, 'High');
  assert.ok(high.score >= 70);

  const low = assessWinterInversionRisk(18.0, 22.0, 8);
  assert.equal(low.riskLevel, 'Low');
  assert.ok(low.score < 40);
});

test('findBestVentilationWindow locates lowest 2-hour PM2.5 window and handles edge arrays', () => {
  const delhi = CITY_PRESETS[0].baselineTelemetry.hourly;
  const window = findBestVentilationWindow(delhi);
  assert.ok(window.avgPm25 > 0);
  assert.equal(window.startLabel, '1 PM');
  assert.equal(window.endLabel, '2 PM');

  const emptyWindow = findBestVentilationWindow([]);
  assert.equal(emptyWindow.startLabel, '1 PM');

  const singleWindow = findBestVentilationWindow([
    { time: '2026-11-27T14:00', hourLabel: '2 PM', pm25: 18.5, usAqi: 64, no2: 20 },
  ]);
  assert.equal(singleWindow.startLabel, '2 PM');
  assert.equal(singleWindow.avgPm25, 18.5);
});

test('estimateIndoorPm25 reflects HEPA filtration and cooking fuel impact', () => {
  const noHepaGas = estimateIndoorPm25(150, {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    hasHepaPurifier: false,
    cookingFuel: 'gas',
    windowDraftLevel: 'moderate',
  });
  const withHepaInduction = estimateIndoorPm25(150, {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    hasHepaPurifier: true,
    cookingFuel: 'induction_electric',
    windowDraftLevel: 'sealed',
  });
  assert.ok(withHepaInduction < noHepaGas);
});

test('calculateHouseholdImpact applies diminishing returns, handles zero checks, and caps at 85%', () => {
  const sampleActions: GuidanceAction[] = [
    {
      id: 'a1',
      category: 'indoor',
      title: 'Seal drafty frames and run HEPA filter',
      timeWindow: 'All day',
      steps: 'Use weatherstripping and run filter on medium.',
      directImpact: 'Cuts indoor fine particulates significantly.',
      healthBenefit: 'Reduces airway irritation overnight.',
      emissionSavings: 'Zero added combustion.',
      exposureReductionPct: 40,
      co2eSavedKgPerDay: 0.4,
      pm25AvoidedMgPerDay: 20,
      difficulty: 'Low-Cost',
    },
    {
      id: 'a2',
      category: 'alternative',
      title: 'Switch solo commute to rail transit',
      timeWindow: '8:00 AM',
      steps: 'Take metro instead of solo sedan.',
      directImpact: 'Removes tailpipe NOx and tire particulates.',
      healthBenefit: 'Avoids cabin exhaust spike.',
      emissionSavings: '3.2 kg CO2e saved daily.',
      exposureReductionPct: 25,
      co2eSavedKgPerDay: 3.2,
      pm25AvoidedMgPerDay: 140,
      difficulty: 'Habit Shift',
    },
    {
      id: 'a3',
      category: 'routine',
      title: 'Shift errands and combine trips',
      timeWindow: '1 PM - 3 PM',
      steps: 'Run errands during midday dip.',
      directImpact: 'Reduces cold-start tailpipe emissions.',
      healthBenefit: 'Avoids rush-hour fumes.',
      emissionSavings: '1.0 kg CO2e saved daily.',
      exposureReductionPct: 60,
      co2eSavedKgPerDay: 1.0,
      pm25AvoidedMgPerDay: 40,
      difficulty: 'Zero-Cost',
    },
  ];

  const zeroImpact = calculateHouseholdImpact(sampleActions, [], 180, DEFAULT_HOUSEHOLD_PROFILE);
  assert.equal(zeroImpact.completedCount, 0);
  assert.equal(zeroImpact.indoorExposureReductionPct, 0);

  const impact = calculateHouseholdImpact(sampleActions, ['a1', 'a2'], 180, DEFAULT_HOUSEHOLD_PROFILE);
  assert.equal(impact.indoorExposureReductionPct, 55);
  assert.equal(impact.co2eSavedKgPerDay, 3.6);
  assert.equal(impact.co2eSavedKgPerMonth, 108);
  assert.equal(impact.pm25AvoidedMgPerDay, 160);
  assert.equal(impact.communityTenHouseholdCo2eKgMonth, 1080);

  const cappedImpact = calculateHouseholdImpact(
    sampleActions,
    ['a1', 'a2', 'a3'],
    180,
    DEFAULT_HOUSEHOLD_PROFILE
  );
  // 1 - (0.6 * 0.75 * 0.4) = 0.82 => 82% (never exceeds 85%)
  assert.ok(cappedImpact.indoorExposureReductionPct <= 85);
});

test('sanitizeHouseholdProfile rejects invalid coordinates and clamps out-of-range fields', () => {
  assert.equal(sanitizeHouseholdProfile(null), null);
  assert.equal(sanitizeHouseholdProfile({ cityName: 'Test', latitude: 999, longitude: 0 }), null);

  const valid = sanitizeHouseholdProfile({
    cityId: 'custom',
    cityName: 'Boise',
    country: 'USA',
    latitude: 43.615,
    longitude: -116.2023,
    householdSize: 99,
    sensitiveGroups: ['children', 'invalid_group'],
    commuteMode: 'transit',
    commuteDistanceKm: -5,
    cookingFuel: 'gas',
    heatingType: 'electric_heat_pump',
    hasHepaPurifier: true,
    windowDraftLevel: 'sealed',
  });

  assert.ok(valid);
  assert.equal(valid.householdSize, 12);
  assert.equal(valid.commuteDistanceKm, 0);
  assert.deepEqual(valid.sensitiveGroups, ['children']);
});

test('sanitizeTelemetry validates and bounds telemetry fields and hourly points', () => {
  assert.equal(sanitizeTelemetry(null), null);
  assert.equal(sanitizeTelemetry({ cityName: 'Delhi', usAqi: 'bad', pm25: 10 }), null);

  const valid = sanitizeTelemetry({
    cityName: 'Lahore',
    country: 'Pakistan',
    latitude: 31.5,
    longitude: 74.3,
    usAqi: 1200,
    pm25: -4,
    pm10: 150,
    no2: 60,
    temperatureC: 100,
    windSpeedKmh: -2,
    humidityPct: 120,
    hourly: [
      { time: '2026-11-27T00:00', hourLabel: '12 AM', pm25: 90.4, usAqi: 170, no2: 40 },
      'invalid-entry',
    ],
  });

  assert.ok(valid);
  assert.equal(valid.usAqi, 999);
  assert.equal(valid.pm25, 0);
  assert.equal(valid.temperatureC, 60);
  assert.equal(valid.windSpeedKmh, 0);
  assert.equal(valid.humidityPct, 100);
  assert.equal(valid.hourly.length, 1);
  assert.equal(valid.hourly[0].hourLabel, '12 AM');
});

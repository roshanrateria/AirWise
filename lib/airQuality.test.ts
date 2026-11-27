import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessWinterInversionRisk,
  calculateHouseholdImpact,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
  sanitizeGuidancePlan,
  sanitizeHouseholdProfile,
  sanitizeTelemetry,
} from './airQuality';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from './cities';
import type { GuidanceAction } from './types';

test('classifyUsAqi maps every US EPA boundary accurately and handles invalid numbers', () => {
  assert.equal(classifyUsAqi(0).level, 'good');
  assert.equal(classifyUsAqi(50).level, 'good');
  assert.equal(classifyUsAqi(51).level, 'moderate');
  assert.equal(classifyUsAqi(100).level, 'moderate');
  assert.equal(classifyUsAqi(101).level, 'sensitive');
  assert.equal(classifyUsAqi(150).level, 'sensitive');
  assert.equal(classifyUsAqi(151).level, 'unhealthy');
  assert.equal(classifyUsAqi(200).level, 'unhealthy');
  assert.equal(classifyUsAqi(201).level, 'very_unhealthy');
  assert.equal(classifyUsAqi(300).level, 'very_unhealthy');
  assert.equal(classifyUsAqi(301).level, 'hazardous');
  assert.equal(classifyUsAqi(-15).level, 'good');
  assert.equal(classifyUsAqi(Number.NaN).level, 'good');
  assert.equal(classifyUsAqi(Number.POSITIVE_INFINITY).level, 'good');
});

test('assessWinterInversionRisk distinguishes High, Moderate, and Low risk and temperature wording', () => {
  const highCold = assessWinterInversionRisk(2.0, 3.5, 165);
  assert.equal(highCold.riskLevel, 'High');
  assert.equal(highCold.score, 100);
  assert.match(highCold.reason, /cold surface air/);

  const highMild = assessWinterInversionRisk(12.0, 4.0, 120);
  assert.equal(highMild.riskLevel, 'High');
  assert.match(highMild.reason, /weak vertical mixing/);

  const moderate = assessWinterInversionRisk(8.0, 8.5, 45);
  assert.equal(moderate.riskLevel, 'Moderate');
  assert.ok(moderate.score >= 40 && moderate.score < 70);

  const low = assessWinterInversionRisk(18.0, 22.0, 8);
  assert.equal(low.riskLevel, 'Low');
  assert.ok(low.score < 40);
});

test('findBestVentilationWindow locates lowest 2-hour PM2.5 window, warns above 90 µg/m³, and handles edge arrays', () => {
  const delhi = CITY_PRESETS[0].baselineTelemetry.hourly;
  const delhiWindow = findBestVentilationWindow(delhi);
  assert.equal(delhiWindow.startLabel, '1 PM');
  assert.equal(delhiWindow.endLabel, '2 PM');
  assert.match(delhiWindow.advice, /Keep windows closed/);

  const london = CITY_PRESETS[4].baselineTelemetry.hourly;
  const londonWindow = findBestVentilationWindow(london);
  assert.equal(londonWindow.startLabel, '1 PM');
  assert.equal(londonWindow.endLabel, '2 PM');
  assert.match(londonWindow.advice, /Air out rooms briefly/);

  const emptyWindow = findBestVentilationWindow([]);
  assert.equal(emptyWindow.startLabel, '1 PM');
  assert.equal(emptyWindow.avgPm25, 0);

  const singleWindow = findBestVentilationWindow([
    { time: '2026-11-27T14:00', hourLabel: '2 PM', pm25: 18.5, usAqi: 64, no2: 20 },
  ]);
  assert.equal(singleWindow.startLabel, '2 PM');
  assert.equal(singleWindow.avgPm25, 18.5);
});

test('estimateIndoorPm25 computes infiltration, indoor combustion, negative clamping, and HEPA attenuation', () => {
  const baseline = estimateIndoorPm25(100, {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    windowDraftLevel: 'moderate',
    cookingFuel: 'gas',
    heatingType: 'space_heater',
    hasHepaPurifier: false,
  });
  // 100 * 0.62 + 14 + 2 = 78.0
  assert.equal(baseline, 78);

  const cleanProtected = estimateIndoorPm25(100, {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    windowDraftLevel: 'sealed',
    cookingFuel: 'induction_electric',
    heatingType: 'electric_heat_pump',
    hasHepaPurifier: true,
  });
  // (100 * 0.42 + 3 + 0) * 0.48 = 21.6
  assert.equal(cleanProtected, 21.6);

  const solidFuelDrafty = estimateIndoorPm25(-50, {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    windowDraftLevel: 'drafty',
    cookingFuel: 'solid_wood_coal',
    heatingType: 'wood_stove',
    hasHepaPurifier: false,
  });
  // 0 * 0.8 + 42 + 28 = 70
  assert.equal(solidFuelDrafty, 70);
});

test('calculateHouseholdImpact applies diminishing returns, handles zero/unknown checks, and caps at 85%', () => {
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
    {
      id: 'a4',
      category: 'indoor',
      title: 'Run DIY box-fan MERV-13 filter',
      timeWindow: '6 PM - 11 PM',
      steps: 'Tape MERV-13 filter onto 20-inch box fan.',
      directImpact: 'Cuts evening particulate peaks.',
      healthBenefit: 'Supports sleep recovery.',
      emissionSavings: 'Low wattage draw.',
      exposureReductionPct: 60,
      co2eSavedKgPerDay: 0.1,
      pm25AvoidedMgPerDay: 10,
      difficulty: 'Low-Cost',
    },
  ];

  const zeroImpact = calculateHouseholdImpact(
    sampleActions,
    ['non-existent-id'],
    180,
    DEFAULT_HOUSEHOLD_PROFILE
  );
  assert.equal(zeroImpact.completedCount, 0);
  assert.equal(zeroImpact.indoorExposureReductionPct, 0);
  assert.equal(zeroImpact.estimatedProtectedIndoorPm25, zeroImpact.estimatedBaselineIndoorPm25);

  const impact = calculateHouseholdImpact(sampleActions, ['a1', 'a2'], 180, DEFAULT_HOUSEHOLD_PROFILE);
  assert.equal(impact.indoorExposureReductionPct, 55);
  assert.equal(impact.co2eSavedKgPerDay, 3.6);
  assert.equal(impact.co2eSavedKgPerMonth, 108);
  assert.equal(impact.pm25AvoidedMgPerDay, 160);
  assert.equal(impact.communityTenHouseholdCo2eKgMonth, 1080);

  const cappedImpact = calculateHouseholdImpact(
    sampleActions,
    ['a1', 'a2', 'a3', 'a4'],
    180,
    DEFAULT_HOUSEHOLD_PROFILE
  );
  // 1 - (0.6 * 0.75 * 0.4 * 0.4) = 0.928 => capped at 85%
  assert.equal(cappedImpact.indoorExposureReductionPct, 85);
});

test('sanitizeHouseholdProfile rejects invalid coordinates and clamps/defaults fields safely', () => {
  assert.equal(sanitizeHouseholdProfile(null), null);
  assert.equal(sanitizeHouseholdProfile({ cityName: '   ', latitude: 20, longitude: 10 }), null);
  assert.equal(sanitizeHouseholdProfile({ cityName: 'Test', latitude: 999, longitude: 0 }), null);
  assert.equal(sanitizeHouseholdProfile({ cityName: 'Test', latitude: 0, longitude: -181 }), null);

  const fallbackDefaults = sanitizeHouseholdProfile({
    cityName: 'Denver',
    latitude: 39.7392,
    longitude: -104.9903,
    commuteMode: 'teleport',
    cookingFuel: 'unknown',
    heatingType: 'unknown',
    windowDraftLevel: 'unknown',
  });
  assert.ok(fallbackDefaults);
  assert.equal(fallbackDefaults.commuteMode, 'car_solo');
  assert.equal(fallbackDefaults.cookingFuel, 'gas');
  assert.equal(fallbackDefaults.heatingType, 'space_heater');
  assert.equal(fallbackDefaults.windowDraftLevel, 'moderate');
  assert.equal(fallbackDefaults.householdSize, 3);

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
  assert.equal(sanitizeTelemetry({ cityName: '', usAqi: 100, pm25: 10 }), null);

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
    source: 'open-meteo-live',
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
  assert.equal(valid.source, 'open-meteo-live');
  assert.equal(valid.hourly.length, 1);
  assert.equal(valid.hourly[0].hourLabel, '12 AM');
});

test('sanitizeGuidancePlan rejects malformed plans and normalizes persisted actions safely', () => {
  assert.equal(sanitizeGuidancePlan(null), null);
  assert.equal(sanitizeGuidancePlan({ headline: 'Valid', actions: [] }), null);
  assert.equal(sanitizeGuidancePlan({ headline: '', actions: [{ title: 'Test' }] }), null);

  const plan = sanitizeGuidancePlan({
    headline: '  Keep indoor air clean today  ',
    actions: [
      {
        id: 'dup',
        category: 'indoor',
        title: 'Run HEPA filter',
        exposureReductionPct: 90,
        co2eSavedKgPerDay: -2,
        pm25AvoidedMgPerDay: 999,
        difficulty: 'Low-Cost',
      },
      {
        id: 'dup',
        category: 'invalid-category',
        title: 'Shift commute',
        difficulty: 'invalid-diff',
      },
    ],
  });

  assert.ok(plan);
  assert.equal(plan.headline, 'Keep indoor air clean today');
  assert.equal(plan.actions.length, 2);
  assert.equal(plan.actions[0].id, 'dup');
  assert.equal(plan.actions[1].id, 'dup-2');
  assert.equal(plan.actions[0].exposureReductionPct, 60);
  assert.equal(plan.actions[0].co2eSavedKgPerDay, 0);
  assert.equal(plan.actions[0].pm25AvoidedMgPerDay, 450);
  assert.equal(plan.actions[1].category, 'routine');
  assert.equal(plan.actions[1].difficulty, 'Zero-Cost');
});

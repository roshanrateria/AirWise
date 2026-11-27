import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessWinterInversionRisk,
  calculateHouseholdImpact,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
  sanitizeHouseholdProfile,
} from './airQuality';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from './cities';
import type { GuidanceAction } from './types';

test('classifyUsAqi maps standard US EPA tiers accurately', () => {
  assert.equal(classifyUsAqi(35).level, 'good');
  assert.equal(classifyUsAqi(88).level, 'moderate');
  assert.equal(classifyUsAqi(138).level, 'sensitive');
  assert.equal(classifyUsAqi(175).level, 'unhealthy');
  assert.equal(classifyUsAqi(248).level, 'very_unhealthy');
  assert.equal(classifyUsAqi(340).level, 'hazardous');
});

test('assessWinterInversionRisk detects high inversion risk on cold calm smoggy days', () => {
  const high = assessWinterInversionRisk(2.0, 3.5, 165);
  assert.equal(high.riskLevel, 'High');
  assert.ok(high.score >= 70);

  const low = assessWinterInversionRisk(18.0, 22.0, 8);
  assert.equal(low.riskLevel, 'Low');
  assert.ok(low.score < 40);
});

test('findBestVentilationWindow locates the lowest 2-hour PM2.5 window', () => {
  const delhi = CITY_PRESETS[0].baselineTelemetry.hourly;
  const window = findBestVentilationWindow(delhi);
  assert.ok(window.avgPm25 > 0);
  assert.ok(window.startLabel.length > 0);
  assert.ok(window.endLabel.length > 0);
  // Midday dip in our curve is around 1 PM - 3 PM
  assert.equal(window.startLabel, '1 PM');
  assert.equal(window.endLabel, '2 PM');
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

test('calculateHouseholdImpact applies diminishing returns and scales emissions accurately', () => {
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
  ];

  const impact = calculateHouseholdImpact(sampleActions, ['a1', 'a2'], 180, DEFAULT_HOUSEHOLD_PROFILE);
  // 1 - (0.6 * 0.75) = 0.55 => 55%
  assert.equal(impact.indoorExposureReductionPct, 55);
  assert.equal(impact.co2eSavedKgPerDay, 3.6);
  assert.equal(impact.co2eSavedKgPerMonth, 108);
  assert.equal(impact.pm25AvoidedMgPerDay, 160);
  assert.equal(impact.communityTenHouseholdCo2eKgMonth, 1080);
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

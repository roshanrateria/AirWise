import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHouseholdProfile } from './airQuality';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from './cities';

test('CITY_PRESETS all contain valid coordinates and 24-hour winter diurnal forecasts', () => {
  assert.equal(CITY_PRESETS.length, 5);
  const ids = new Set<string>();

  for (const preset of CITY_PRESETS) {
    assert.ok(preset.id.length > 0);
    assert.ok(!ids.has(preset.id), `Duplicate preset id: ${preset.id}`);
    ids.add(preset.id);

    assert.ok(preset.latitude >= -90 && preset.latitude <= 90);
    assert.ok(preset.longitude >= -180 && preset.longitude <= 180);
    assert.equal(preset.baselineTelemetry.hourly.length, 24);
    assert.ok(preset.baselineTelemetry.usAqi > 0);
    assert.ok(preset.baselineTelemetry.pm25 > 0);

    for (const point of preset.baselineTelemetry.hourly) {
      assert.ok(point.pm25 > 0);
      assert.ok(point.usAqi > 0);
      assert.match(point.hourLabel, /^\d{1,2} (AM|PM)$/);
    }
  }
});

test('DEFAULT_HOUSEHOLD_PROFILE passes validation via sanitizeHouseholdProfile', () => {
  const sanitized = sanitizeHouseholdProfile(DEFAULT_HOUSEHOLD_PROFILE);
  assert.deepEqual(sanitized, DEFAULT_HOUSEHOLD_PROFILE);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelemetryFromOpenMeteo,
  formatHourLabel,
  normalizeGeocodingResults,
  resolveRegionalBaselineTelemetry,
  searchPresetCities,
  TelemetryCache,
  validateCoordinates,
  validateSearchQuery,
} from './telemetry';

test('formatHourLabel converts ISO timestamps to 12-hour labels and preserves invalid strings', () => {
  assert.equal(formatHourLabel('2026-11-27T00:00'), '12 AM');
  assert.equal(formatHourLabel('2026-11-27T09:00'), '9 AM');
  assert.equal(formatHourLabel('2026-11-27T12:00'), '12 PM');
  assert.equal(formatHourLabel('2026-11-27T15:00'), '3 PM');
  assert.equal(formatHourLabel('2026-11-27T23:00'), '11 PM');
  assert.equal(formatHourLabel('unformatted'), 'unformatted');
});

test('validateSearchQuery and validateCoordinates enforce input bounds', () => {
  assert.equal(validateSearchQuery(null), null);
  assert.equal(validateSearchQuery(' '), null);
  assert.equal(validateSearchQuery('a'), null);
  assert.equal(validateSearchQuery('a'.repeat(81)), null);
  assert.equal(validateSearchQuery('  Milan  '), 'Milan');

  assert.equal(validateCoordinates(null, '10'), null);
  assert.equal(validateCoordinates('91', '0'), null);
  assert.equal(validateCoordinates('0', '-181'), null);
  assert.deepEqual(validateCoordinates('40.7608', '-111.891'), {
    lat: 40.7608,
    lon: -111.891,
  });
});

test('normalizeGeocodingResults and searchPresetCities return clean city entries', () => {
  const normalized = normalizeGeocodingResults({
    results: [
      {
        id: 123,
        name: 'Salt Lake City',
        admin1: 'Utah',
        country: 'United States',
        latitude: 40.7608,
        longitude: -111.891,
      },
      {
        id: 456,
        name: 'Berlin',
        admin1: 'Berlin',
        country: 'Germany',
        latitude: 52.52,
        longitude: 13.4,
      },
      { name: 'BrokenEntry' },
    ],
  });

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].cityName, 'Salt Lake City, Utah');
  assert.equal(normalized[1].cityName, 'Berlin');

  const presets = searchPresetCities('lahore');
  assert.equal(presets.length, 1);
  assert.equal(presets[0].country, 'Pakistan');
  assert.deepEqual(searchPresetCities('   '), []);
});

test('buildTelemetryFromOpenMeteo handles live payloads and partial nulls safely', () => {
  const telemetry = buildTelemetryFromOpenMeteo(
    {
      current: {
        us_aqi: 142.4,
        pm2_5: 52.14,
        pm10: 84.96,
        nitrogen_dioxide: 46.6,
        ozone: 29.2,
      },
      hourly: {
        time: ['2026-11-27T00:00', '2026-11-27T01:00'],
        pm2_5: [55.26, null],
        us_aqi: [148, null],
        nitrogen_dioxide: [40, null],
      },
    },
    {
      current: {
        temperature_2m: -2.44,
        relative_humidity_2m: 83.4,
        wind_speed_10m: 4.56,
      },
    },
    'Salt Lake City',
    'United States',
    40.7608,
    -111.891,
    '2026-11-27T08:00:00.000Z'
  );

  assert.equal(telemetry.source, 'open-meteo-live');
  assert.equal(telemetry.usAqi, 142);
  assert.equal(telemetry.pm25, 52.1);
  assert.equal(telemetry.temperatureC, -2.4);
  assert.equal(telemetry.windSpeedKmh, 4.6);
  assert.equal(telemetry.humidityPct, 83);
  assert.equal(telemetry.hourly.length, 2);
  assert.equal(telemetry.hourly[0].hourLabel, '12 AM');
  assert.equal(telemetry.hourly[1].pm25, 52.1);
});

test('resolveRegionalBaselineTelemetry matches nearby preset or defaults gracefully', () => {
  const slc = resolveRegionalBaselineTelemetry(40.76, -111.89, '', '');
  assert.equal(slc.cityName, 'Salt Lake City');
  assert.equal(slc.source, 'regional-baseline');

  const custom = resolveRegionalBaselineTelemetry(10, 10, 'Custom Town', 'Nowhere');
  assert.equal(custom.cityName, 'Custom Town');
  assert.equal(custom.country, 'Nowhere');
  assert.equal(custom.source, 'regional-baseline');
});

test('TelemetryCache respects TTL expiration and bounded maxEntries LRU eviction', () => {
  const cache = new TelemetryCache(1000, 2);
  const sample = resolveRegionalBaselineTelemetry(28.6, 77.2, 'New Delhi', 'India');

  cache.set('k1', { ...sample, cityName: 'City 1' }, 100);
  cache.set('k2', { ...sample, cityName: 'City 2' }, 100);
  // Access k1 so k2 becomes least-recently-used
  assert.equal(cache.get('k1', 500)?.cityName, 'City 1');

  cache.set('k3', { ...sample, cityName: 'City 3' }, 500);
  assert.equal(cache.size, 2);
  assert.equal(cache.get('k2', 600), null);
  assert.equal(cache.get('k1', 600)?.cityName, 'City 1');
  // Expired after TTL
  assert.equal(cache.get('k1', 1200), null);
});

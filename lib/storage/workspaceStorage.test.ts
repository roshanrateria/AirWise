import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HOUSEHOLD_PROFILE } from '../cities';
import type { GuidancePlan } from '../types';
import {
  loadWorkspaceSnapshot,
  saveCheckedIds,
  saveGuidancePlan,
  saveProfile,
} from './workspaceStorage';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    rawMap: map,
  };
}

const SAMPLE_PLAN: GuidancePlan = {
  headline: 'Keep indoor air sealed during morning inversion',
  inversionExplanation: 'Calm winds trap street-level PM2.5.',
  bestVentilationWindow: 'Ventilate briefly 1 PM–2 PM.',
  outdoorSafetySummary: 'Use fitted N95 outdoors during peaks.',
  communityMultiplierNote: '20 households reduce local smoke.',
  actions: [
    {
      id: 'hepa-run',
      category: 'indoor',
      title: 'Run HEPA filter continuously',
      timeWindow: 'All day',
      steps: 'Place purifier in main bedroom on medium.',
      directImpact: 'Cuts indoor PM2.5 by ~50%.',
      healthBenefit: 'Protects children overnight.',
      emissionSavings: 'Low wattage draw.',
      exposureReductionPct: 45,
      co2eSavedKgPerDay: 0.2,
      pm25AvoidedMgPerDay: 15,
      difficulty: 'Zero-Cost',
    },
  ],
  modelUsed: 'gemini-3.1-flash-lite',
  generatedAt: '2026-11-27T08:00:00.000Z',
};

test('workspaceStorage persists and sanitizes profile, checkedIds, and guidance plan', () => {
  const storage = createMemoryStorage();

  saveProfile(DEFAULT_HOUSEHOLD_PROFILE, storage);
  saveCheckedIds(['hepa-run'], storage);
  saveGuidancePlan(SAMPLE_PLAN, storage);

  const snapshot = loadWorkspaceSnapshot(storage);
  assert.deepEqual(snapshot.profile, DEFAULT_HOUSEHOLD_PROFILE);
  assert.deepEqual(snapshot.checkedIds, ['hepa-run']);
  assert.equal(snapshot.plan?.headline, SAMPLE_PLAN.headline);
  assert.equal(snapshot.plan?.actions.length, 1);
});

test('workspaceStorage handles null storage and corrupted JSON gracefully', () => {
  assert.deepEqual(loadWorkspaceSnapshot(null), {
    profile: null,
    checkedIds: [],
    plan: null,
  });

  const brokenStorage = createMemoryStorage();
  brokenStorage.setItem('airwise_profile_v1', '{broken-json');
  brokenStorage.setItem('airwise_checked_v1', '[123, "ok"]');

  const snapshot = loadWorkspaceSnapshot(brokenStorage);
  assert.equal(snapshot.profile, null);
  assert.deepEqual(snapshot.checkedIds, []);
  assert.equal(snapshot.plan, null);
});

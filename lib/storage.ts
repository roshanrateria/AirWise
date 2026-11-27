import { DEFAULT_HOUSEHOLD_PROFILE } from './cities';
import type { GuidancePlan, HouseholdProfile } from './types';
import { sanitizeGuidancePlan, sanitizeHouseholdProfile } from './validation';

const PROFILE_STORAGE_KEY = 'airwise_profile_v1';
const CHECKED_STORAGE_KEY = 'airwise_checked_v1';
const PLAN_STORAGE_KEY = 'airwise_plan_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StoredWorkspaceState {
  profile: HouseholdProfile;
  checkedIds: string[];
  plan: GuidancePlan | null;
}

/**
 * Safely reads and validates persisted household profile, committed action IDs, and guidance plan.
 */
export function loadWorkspaceState(storage: StorageLike | null | undefined): StoredWorkspaceState {
  const result: StoredWorkspaceState = {
    profile: DEFAULT_HOUSEHOLD_PROFILE,
    checkedIds: [],
    plan: null,
  };

  if (!storage) return result;

  try {
    const rawProfile = storage.getItem(PROFILE_STORAGE_KEY);
    if (rawProfile) {
      const sanitized = sanitizeHouseholdProfile(JSON.parse(rawProfile));
      if (sanitized) result.profile = sanitized;
    }

    const rawChecked = storage.getItem(CHECKED_STORAGE_KEY);
    if (rawChecked) {
      const parsedIds: unknown = JSON.parse(rawChecked);
      if (Array.isArray(parsedIds)) {
        result.checkedIds = parsedIds.filter((id): id is string => typeof id === 'string');
      }
    }

    const rawPlan = storage.getItem(PLAN_STORAGE_KEY);
    if (rawPlan) {
      const sanitizedPlan = sanitizeGuidancePlan(JSON.parse(rawPlan));
      if (sanitizedPlan) result.plan = sanitizedPlan;
    }
  } catch {
    // Ignore malformed browser storage values and preserve safe defaults
  }

  return result;
}

function safeWrite(storage: StorageLike | null | undefined, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function saveStoredProfile(storage: StorageLike | null | undefined, profile: HouseholdProfile): void {
  safeWrite(storage, PROFILE_STORAGE_KEY, profile);
}

export function saveStoredCheckedIds(storage: StorageLike | null | undefined, checkedIds: string[]): void {
  safeWrite(storage, CHECKED_STORAGE_KEY, checkedIds);
}

export function saveStoredPlan(storage: StorageLike | null | undefined, plan: GuidancePlan): void {
  safeWrite(storage, PLAN_STORAGE_KEY, plan);
}

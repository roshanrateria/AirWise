import type { GuidancePlan, HouseholdProfile } from '../types';
import { sanitizeGuidancePlan, sanitizeHouseholdProfile } from '../validators/payloadSanitizers';

const PROFILE_STORAGE_KEY = 'airwise_profile_v1';
const CHECKED_STORAGE_KEY = 'airwise_checked_v1';
const PLAN_STORAGE_KEY = 'airwise_plan_v1';

export interface WorkspaceSnapshot {
  profile: HouseholdProfile | null;
  checkedIds: string[];
  plan: GuidancePlan | null;
}

/**
 * Safely reads persisted household profile, committed action IDs, and cached plan from localStorage.
 */
export function loadWorkspaceSnapshot(storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null): WorkspaceSnapshot {
  if (!storage) {
    return { profile: null, checkedIds: [], plan: null };
  }

  let profile: HouseholdProfile | null = null;
  let checkedIds: string[] = [];
  let plan: GuidancePlan | null = null;

  try {
    const rawProfile = storage.getItem(PROFILE_STORAGE_KEY);
    if (rawProfile) {
      profile = sanitizeHouseholdProfile(JSON.parse(rawProfile));
    }

    const rawChecked = storage.getItem(CHECKED_STORAGE_KEY);
    if (rawChecked) {
      const parsedIds = JSON.parse(rawChecked);
      if (Array.isArray(parsedIds)) {
        checkedIds = parsedIds.filter((id): id is string => typeof id === 'string');
      }
    }

    const rawPlan = storage.getItem(PLAN_STORAGE_KEY);
    if (rawPlan) {
      plan = sanitizeGuidancePlan(JSON.parse(rawPlan));
    }
  } catch {
    // Ignore malformed localStorage entries gracefully
  }

  return { profile, checkedIds, plan };
}

export function saveProfile(
  profile: HouseholdProfile,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

export function saveCheckedIds(
  checkedIds: string[],
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(checkedIds));
  } catch {
    // Ignore quota errors
  }
}

export function saveGuidancePlan(
  plan: GuidancePlan,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // Ignore quota errors
  }
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from '@/lib/cities';
import {
  loadWorkspaceSnapshot,
  saveCheckedIds,
  saveGuidancePlan,
  saveProfile,
} from '@/lib/storage/workspaceStorage';
import type { AirQualityTelemetry, GuidancePlan, HouseholdProfile } from '@/lib/types';

export interface CitySelection {
  id: string;
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
}

const INITIAL_TELEMETRY: AirQualityTelemetry = {
  ...CITY_PRESETS[0].baselineTelemetry,
  updatedAt: '2026-11-27T08:00:00.000Z',
  source: 'regional-baseline',
};

/**
 * Workspace MVC controller hook managing household profile, live telemetry,
 * AI guidance plan generation, action commitments, and localStorage persistence.
 */
export function useAirWiseController() {
  const [profile, setProfile] = useState<HouseholdProfile>(DEFAULT_HOUSEHOLD_PROFILE);
  const [telemetry, setTelemetry] = useState<AirQualityTelemetry>(INITIAL_TELEMETRY);
  const [plan, setPlan] = useState<GuidancePlan | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [isFetchingTelemetry, setIsFetchingTelemetry] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [guidanceError, setGuidanceError] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  const guidanceSeqRef = useRef(0);
  const citySeqRef = useRef(0);
  const didInitRef = useRef(false);

  const generateGuidance = useCallback(
    async (targetProfile: HouseholdProfile, targetTelemetry: AirQualityTelemetry) => {
      const seq = ++guidanceSeqRef.current;
      setIsGeneratingPlan(true);
      setGuidanceError(null);
      try {
        const res = await fetch('/api/guidance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile: targetProfile,
            telemetry: targetTelemetry,
          }),
        });
        const data = (await res.json()) as { plan?: GuidancePlan; error?: string };
        if (seq !== guidanceSeqRef.current) return;
        if (!res.ok || !data.plan) {
          setGuidanceError(data.error ?? 'Failed to generate air quality guidance.');
          return;
        }
        setPlan(data.plan);
        saveGuidancePlan(data.plan);
      } catch {
        if (seq === guidanceSeqRef.current) {
          setGuidanceError('Network error while generating tailored guidance.');
        }
      } finally {
        if (seq === guidanceSeqRef.current) {
          setIsGeneratingPlan(false);
        }
      }
    },
    []
  );

  const fetchTelemetryForCity = useCallback(
    async (
      lat: number,
      lon: number,
      cityName: string,
      country: string,
      shouldRefreshPlan: boolean,
      activeProfile: HouseholdProfile,
      fallbackTelemetry: AirQualityTelemetry
    ) => {
      const seq = ++citySeqRef.current;
      setIsFetchingTelemetry(true);
      let nextTelemetry: AirQualityTelemetry = fallbackTelemetry;
      try {
        const url = `/api/air-quality?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(
          lon
        )}&city=${encodeURIComponent(cityName)}&country=${encodeURIComponent(country)}`;
        const res = await fetch(url);
        const data = (await res.json()) as { telemetry?: AirQualityTelemetry };
        if (seq !== citySeqRef.current) return;
        if (res.ok && data.telemetry) {
          nextTelemetry = data.telemetry;
          setTelemetry(nextTelemetry);
        }
      } catch {
        // Retain fallback telemetry when offline
      } finally {
        if (seq === citySeqRef.current) {
          setIsFetchingTelemetry(false);
        }
      }

      if (seq === citySeqRef.current && shouldRefreshPlan) {
        await generateGuidance(activeProfile, nextTelemetry);
      }
    },
    [generateGuidance]
  );

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    async function initWorkspace() {
      await Promise.resolve();
      const snapshot = loadWorkspaceSnapshot();
      const initialProfile = snapshot.profile ?? DEFAULT_HOUSEHOLD_PROFILE;

      if (snapshot.profile) setProfile(snapshot.profile);
      if (snapshot.checkedIds.length > 0) setCheckedIds(snapshot.checkedIds);
      if (snapshot.plan) setPlan(snapshot.plan);

      setHasHydrated(true);
      await fetchTelemetryForCity(
        initialProfile.latitude,
        initialProfile.longitude,
        initialProfile.cityName,
        initialProfile.country,
        !snapshot.plan,
        initialProfile,
        INITIAL_TELEMETRY
      );
    }

    void initWorkspace();
  }, [fetchTelemetryForCity]);

  const handleProfileChange = useCallback((next: HouseholdProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const handleSelectCity = useCallback(
    (city: CitySelection) => {
      const nextProfile: HouseholdProfile = {
        ...profile,
        cityId: city.id,
        cityName: city.cityName,
        country: city.country,
        latitude: city.latitude,
        longitude: city.longitude,
      };
      setProfile(nextProfile);
      saveProfile(nextProfile);
      setCheckedIds([]);
      saveCheckedIds([]);

      void fetchTelemetryForCity(
        city.latitude,
        city.longitude,
        city.cityName,
        city.country,
        true,
        nextProfile,
        telemetry
      );
    },
    [fetchTelemetryForCity, profile, telemetry]
  );

  const handleToggleAction = useCallback((id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      saveCheckedIds(next);
      return next;
    });
  }, []);

  const handleSelectAllActions = useCallback(() => {
    if (!plan) return;
    const allIds = plan.actions.map((a) => a.id);
    setCheckedIds(allIds);
    saveCheckedIds(allIds);
  }, [plan]);

  const handleClearAllActions = useCallback(() => {
    setCheckedIds([]);
    saveCheckedIds([]);
  }, []);

  const handleManualGenerate = useCallback(() => {
    void generateGuidance(profile, telemetry);
  }, [generateGuidance, profile, telemetry]);

  return {
    profile,
    telemetry,
    plan,
    checkedIds,
    isFetchingTelemetry,
    isGeneratingPlan,
    guidanceError,
    hasHydrated,
    handleProfileChange,
    handleSelectCity,
    handleToggleAction,
    handleSelectAllActions,
    handleClearAllActions,
    handleManualGenerate,
  };
}

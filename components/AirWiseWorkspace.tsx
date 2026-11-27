'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import AdvisorPanel from './AdvisorPanel';
import GuidanceSection from './GuidanceSection';
import HouseholdProfilePanel from './HouseholdProfilePanel';
import ImpactLedger from './ImpactLedger';
import TelemetryOverview from './TelemetryOverview';
import TopBar from './TopBar';
import { sanitizeHouseholdProfile } from '@/lib/airQuality';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from '@/lib/cities';
import type { AirQualityTelemetry, GuidancePlan, HouseholdProfile } from '@/lib/types';

const PROFILE_STORAGE_KEY = 'airwise_profile_v1';
const CHECKED_STORAGE_KEY = 'airwise_checked_v1';
const PLAN_STORAGE_KEY = 'airwise_plan_v1';

const INITIAL_TELEMETRY: AirQualityTelemetry = {
  ...CITY_PRESETS[0].baselineTelemetry,
  updatedAt: '2026-11-27T08:00:00.000Z',
  source: 'regional-baseline',
};

export default function AirWiseWorkspace() {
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
        try {
          localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(data.plan));
        } catch {
          // Ignore storage quota errors
        }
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
        // Keep fallback telemetry if offline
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

  // Hydrate saved profile & commitments asynchronously on mount, then fetch live telemetry + initial plan
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    async function initWorkspace() {
      await Promise.resolve();
      let initialProfile = DEFAULT_HOUSEHOLD_PROFILE;
      let cachedPlan: GuidancePlan | null = null;

      try {
        const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (savedProfile) {
          const sanitized = sanitizeHouseholdProfile(JSON.parse(savedProfile));
          if (sanitized) {
            initialProfile = sanitized;
            setProfile(sanitized);
          }
        }

        const savedChecked = localStorage.getItem(CHECKED_STORAGE_KEY);
        if (savedChecked) {
          const parsedIds = JSON.parse(savedChecked);
          if (Array.isArray(parsedIds)) {
            setCheckedIds(parsedIds.filter((id): id is string => typeof id === 'string'));
          }
        }

        const savedPlan = localStorage.getItem(PLAN_STORAGE_KEY);
        if (savedPlan) {
          const parsedPlan = JSON.parse(savedPlan) as GuidancePlan;
          if (parsedPlan && Array.isArray(parsedPlan.actions) && parsedPlan.actions.length > 0) {
            cachedPlan = parsedPlan;
            setPlan(parsedPlan);
          }
        }
      } catch {
        // Ignore malformed localStorage
      }

      setHasHydrated(true);
      await fetchTelemetryForCity(
        initialProfile.latitude,
        initialProfile.longitude,
        initialProfile.cityName,
        initialProfile.country,
        !cachedPlan,
        initialProfile,
        INITIAL_TELEMETRY
      );
    }

    void initWorkspace();
  }, [fetchTelemetryForCity]);

  function handleProfileChange(next: HouseholdProfile) {
    setProfile(next);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  function handleSelectCity(city: {
    id: string;
    cityName: string;
    country: string;
    latitude: number;
    longitude: number;
  }) {
    const nextProfile: HouseholdProfile = {
      ...profile,
      cityId: city.id,
      cityName: city.cityName,
      country: city.country,
      latitude: city.latitude,
      longitude: city.longitude,
    };
    handleProfileChange(nextProfile);
    setCheckedIds([]);
    try {
      localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // Ignore
    }
    void fetchTelemetryForCity(
      city.latitude,
      city.longitude,
      city.cityName,
      city.country,
      true,
      nextProfile,
      telemetry
    );
  }

  function handleToggleAction(id: string) {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }

  function handleSelectAllActions() {
    if (!plan) return;
    const allIds = plan.actions.map((a) => a.id);
    setCheckedIds(allIds);
    try {
      localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify(allIds));
    } catch {
      // Ignore
    }
  }

  function handleClearAllActions() {
    setCheckedIds([]);
    try {
      localStorage.setItem(CHECKED_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // Ignore
    }
  }

  function handleManualGenerate() {
    void generateGuidance(profile, telemetry);
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {isFetchingTelemetry
          ? `Loading air quality data for ${profile.cityName}.`
          : isGeneratingPlan
          ? `Updating tailored guidance for ${profile.cityName}.`
          : plan
          ? `Guidance ready for ${telemetry.cityName}, US AQI ${telemetry.usAqi}.`
          : ''}
      </div>

      <TopBar isGenerating={isGeneratingPlan} onGenerate={handleManualGenerate} />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {/* Clean Editorial Intro */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="mb-8 max-w-3xl"
        >
          <p className="text-xs font-medium text-teal-800">
            Urban Air Quality Assistant · Winter Smog & Exposure Planning
          </p>
          <h1
            className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Protect your home from winter smog and cut daily emissions
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            AirWise pairs live hourly air-quality telemetry with your household setup to recommend
            timed ventilation windows, low-cost indoor air hacks, and practical low-emission
            alternatives—showing the direct health and climate impact of every choice.
          </p>
        </motion.div>

        {/* Main 2-column Responsive Workspace */}
        <div
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
          data-hydrated={hasHydrated ? 'true' : 'false'}
        >
          <div className="lg:col-span-4 lg:sticky lg:top-22">
            <HouseholdProfilePanel
              profile={profile}
              onChangeProfile={handleProfileChange}
              onSelectCity={handleSelectCity}
              onGenerate={handleManualGenerate}
              isGenerating={isGeneratingPlan}
            />
          </div>

          <div className="space-y-6 lg:col-span-8">
            <TelemetryOverview
              telemetry={telemetry}
              profile={profile}
              isLoading={isFetchingTelemetry}
            />

            <GuidanceSection
              plan={plan}
              isLoading={isGeneratingPlan}
              error={guidanceError}
              checkedIds={checkedIds}
              onToggleAction={handleToggleAction}
              onRetry={handleManualGenerate}
            />

            <ImpactLedger
              plan={plan}
              checkedIds={checkedIds}
              telemetry={telemetry}
              profile={profile}
              onSelectAll={handleSelectAllActions}
              onClearAll={handleClearAllActions}
            />

            <AdvisorPanel key={profile.cityName} profile={profile} telemetry={telemetry} />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>AirWise Urban Air Quality Assistant</span>
          <span>Live air & weather telemetry via Open-Meteo · Guidance powered by Gemini 3.1 Flash Lite</span>
        </div>
      </footer>
    </div>
  );
}

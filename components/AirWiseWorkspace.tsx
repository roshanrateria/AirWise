'use client';

import { motion } from 'motion/react';
import { useAirWiseController } from '@/hooks/useAirWiseController';
import AdvisorPanel from './AdvisorPanel';
import GuidanceSection from './GuidanceSection';
import HouseholdProfilePanel from './HouseholdProfilePanel';
import ImpactLedger from './ImpactLedger';
import TelemetryOverview from './TelemetryOverview';
import TopBar from './TopBar';

export default function AirWiseWorkspace() {
  const {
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
  } = useAirWiseController();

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

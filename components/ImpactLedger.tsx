'use client';

import { calculateHouseholdImpact } from '@/lib/airQuality';
import type { AirQualityTelemetry, GuidancePlan, HouseholdProfile } from '@/lib/types';

interface ImpactLedgerProps {
  plan: GuidancePlan | null;
  checkedIds: string[];
  telemetry: AirQualityTelemetry;
  profile: HouseholdProfile;
  onSelectAll: () => void;
  onClearAll: () => void;
}

export default function ImpactLedger({
  plan,
  checkedIds,
  telemetry,
  profile,
  onSelectAll,
  onClearAll,
}: ImpactLedgerProps) {
  const actions = plan?.actions ?? [];
  const summary = calculateHouseholdImpact(actions, checkedIds, telemetry.pm25, profile);

  return (
    <section
      id="impact"
      aria-labelledby="impact-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-medium text-teal-800">
            Real-Time Choice Impact · {profile.householdSize}-Person Household
          </span>
          <h2 id="impact-heading" className="mt-1 text-xl font-semibold text-slate-900">
            Direct Impact Ledger
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Commit to actions above to measure your family’s indoor PM2.5 reduction and daily emissions avoided.
          </p>
        </div>

        {actions.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Commit all recommended actions"
              onClick={onSelectAll}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              Commit All
            </button>
            <button
              type="button"
              aria-label="Clear all committed actions"
              onClick={onClearAll}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="border-b border-slate-100 pb-3 lg:border-b-0 lg:border-r lg:pr-4 lg:pb-0">
          <div className="text-xs font-medium text-slate-500">Indoor Exposure Drop</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-teal-800">
              -{summary.indoorExposureReductionPct}%
            </span>
          </div>
          <div className="mt-1 font-mono-tabular text-xs text-slate-600">
            {summary.estimatedBaselineIndoorPm25} → {summary.estimatedProtectedIndoorPm25} µg/m³
          </div>
        </div>

        <div className="border-b border-slate-100 pb-3 lg:border-b-0 lg:border-r lg:pr-4 lg:pb-0">
          <div className="text-xs font-medium text-slate-500">Daily CO₂e Avoided</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {summary.co2eSavedKgPerDay.toFixed(1)}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">kg/day</span>
          </div>
          <div className="mt-1 font-mono-tabular text-xs text-slate-600">
            {summary.co2eSavedKgPerMonth.toFixed(0)} kg CO₂e / 30 days
          </div>
        </div>

        <div className="lg:border-r lg:border-slate-100 lg:pr-4">
          <div className="text-xs font-medium text-slate-500">Local PM2.5 Prevented</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {summary.pm25AvoidedMgPerDay}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">mg/day</span>
          </div>
          <div className="mt-1 font-mono-tabular text-xs text-slate-600">
            {summary.completedCount} of {summary.totalActionsCount} actions committed
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">10-Household Block Ripple</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {summary.communityTenHouseholdCo2eKgMonth}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">kg/mo</span>
          </div>
          <div className="mt-1 text-xs text-slate-600">
            If 10 nearby families adopt these choices
          </div>
        </div>
      </div>

      {plan?.communityMultiplierNote && (
        <div className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-700">
          <span className="font-semibold text-slate-900">Neighborhood multiplier: </span>
          {plan.communityMultiplierNote}
        </div>
      )}
    </section>
  );
}

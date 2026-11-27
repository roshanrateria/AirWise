'use client';

import { useState } from 'react';
import { Check, Circle, AlertCircle, RotateCcw } from 'lucide-react';
import type { GuidanceCategory, GuidancePlan } from '@/lib/types';

interface GuidanceSectionProps {
  plan: GuidancePlan | null;
  isLoading: boolean;
  error: string | null;
  checkedIds: string[];
  onToggleAction: (id: string) => void;
  onRetry: () => void;
}

const CATEGORY_LABELS: Record<GuidanceCategory, string> = {
  routine: 'Daily Routine',
  indoor: 'Indoor Air Hack',
  alternative: 'Sustainable Alternative',
};

export default function GuidanceSection({
  plan,
  isLoading,
  error,
  checkedIds,
  onToggleAction,
  onRetry,
}: GuidanceSectionProps) {
  const [activeTab, setActiveTab] = useState<'all' | GuidanceCategory>('all');
  const checkedSet = new Set(checkedIds);

  const filteredActions =
    plan?.actions.filter((a) => (activeTab === 'all' ? true : a.category === activeTab)) ?? [];

  const tabs = [
    { id: 'all', label: 'All Actions' },
    { id: 'routine', label: 'Daily Routine' },
    { id: 'indoor', label: 'Indoor Hacks' },
    { id: 'alternative', label: 'Alternatives' },
  ] as const;

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    else return;

    e.preventDefault();
    const targetTab = tabs[nextIdx];
    setActiveTab(targetTab.id);
    const el = document.getElementById(`guidance-tab-${targetTab.id}`);
    el?.focus();
  }

  return (
    <section
      id="guidance"
      aria-labelledby="guidance-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5">
        <div>
          <span className="text-xs font-medium text-teal-800">
            Tailored Family Strategy · {plan?.modelUsed ?? 'gemini-3.1-flash-lite'}
          </span>
          <h2 id="guidance-heading" className="mt-1 text-xl font-semibold text-slate-900">
            Low-Emission Routine, Indoor Hacks & Alternatives
          </h2>
        </div>

        {/* Interactive Segmented Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter guidance actions"
          className="inline-flex w-fit flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {tabs.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`guidance-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="guidance-tabpanel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  selected
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error State */}
      {error && !isLoading && (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold">Guidance generation paused</div>
              <p className="mt-0.5 text-xs text-rose-800">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-900 hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry AI Guidance</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton State */}
      {isLoading && (
        <div className="mt-5 space-y-4" aria-busy="true" aria-label="Loading tailored guidance">
          <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-lg border border-slate-200 bg-slate-50" />
            ))}
          </div>
        </div>
      )}

      {/* Populated Guidance Plan */}
      {!isLoading && plan && (
        <div
          id="guidance-tabpanel"
          role="tabpanel"
          aria-labelledby={`guidance-tab-${activeTab}`}
          className="mt-5 space-y-6"
        >
          {/* Brief Strategy Overview */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-900">{plan.headline}</p>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-slate-700 md:grid-cols-3">
              <div>
                <div className="font-semibold text-slate-900">Why Smog Lingers Today</div>
                <p className="mt-1 leading-relaxed">{plan.inversionExplanation}</p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Ventilation Strategy</div>
                <p className="mt-1 leading-relaxed">{plan.bestVentilationWindow}</p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Outdoor & Mask Guidance</div>
                <p className="mt-1 leading-relaxed">{plan.outdoorSafetySummary}</p>
              </div>
            </div>
          </div>

          {/* Action List */}
          {filteredActions.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No actions found in this category. Switch to All Actions to view your full plan.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredActions.map((action) => {
                const isDone = checkedSet.has(action.id);
                return (
                  <article
                    key={action.id}
                    className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                      isDone
                        ? 'border-teal-300 bg-teal-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-medium text-teal-800">
                          {CATEGORY_LABELS[action.category]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{action.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{action.timeWindow}</span>
                      </div>

                      <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                        {action.title}
                      </h3>

                      <p className="mt-2 text-sm leading-relaxed text-slate-700">{action.steps}</p>

                      {/* Direct Impact & Health/Emission Breakdown */}
                      <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                        <div>
                          <dt className="inline font-semibold text-slate-900">Direct impact: </dt>
                          <dd className="inline text-slate-700">{action.directImpact}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-slate-900">Health benefit: </dt>
                          <dd className="inline text-slate-600">{action.healthBenefit}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-slate-900">Emissions cut: </dt>
                          <dd className="inline text-slate-600">{action.emissionSavings}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <div className="font-mono-tabular text-xs text-slate-600">
                        -{action.exposureReductionPct}% exposure · -{action.co2eSavedKgPerDay} kg CO₂e/d
                      </div>

                      <button
                        type="button"
                        aria-pressed={isDone}
                        aria-label={`${isDone ? 'Committed' : 'Commit action'}: ${action.title}`}
                        onClick={() => onToggleAction(action.id)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                          isDone
                            ? 'border-teal-700 bg-teal-700 text-white hover:bg-teal-800'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {isDone ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Committed</span>
                          </>
                        ) : (
                          <>
                            <Circle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>Commit Action</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Empty Initial State before plan loads */}
      {!isLoading && !plan && !error && (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
          <p className="text-sm text-slate-700">
            Select your city and household profile, then click Update Guidance to generate a
            customized daily plan.
          </p>
        </div>
      )}
    </section>
  );
}

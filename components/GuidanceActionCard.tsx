'use client';

import { Check, Circle } from 'lucide-react';
import type { GuidanceAction, GuidanceCategory } from '@/lib/types';

const CATEGORY_LABELS: Record<GuidanceCategory, string> = {
  routine: 'Daily Routine',
  indoor: 'Indoor Air Hack',
  alternative: 'Sustainable Alternative',
};

interface GuidanceActionCardProps {
  action: GuidanceAction;
  isDone: boolean;
  onToggle: (id: string) => void;
}

export default function GuidanceActionCard({
  action,
  isDone,
  onToggle,
}: GuidanceActionCardProps) {
  return (
    <article
      className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
        isDone ? 'border-teal-300 bg-teal-50/40' : 'border-slate-200 bg-white'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span className="font-medium text-teal-800">
            {CATEGORY_LABELS[action.category]}
          </span>
          <span aria-hidden="true">·</span>
          <span>{action.difficulty}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{action.timeWindow}</span>
        </div>

        <h3 className="mt-1.5 text-base font-semibold text-slate-900">{action.title}</h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-700">{action.steps}</p>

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
          onClick={() => onToggle(action.id)}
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
}

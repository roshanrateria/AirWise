'use client';

import { useState } from 'react';
import { Send, AlertCircle } from 'lucide-react';
import type { AirQualityTelemetry, HouseholdProfile } from '@/lib/types';

interface AdvisorPanelProps {
  profile: HouseholdProfile;
  telemetry: AirQualityTelemetry;
}

interface AdvisorResult {
  answer: string;
  directImpactSummary: string;
  quickSteps: string[];
  modelUsed: string;
}

const SAMPLE_QUESTIONS = [
  'Is outdoor play or sports safe for kids today, and when?',
  'How do I build a low-cost DIY box-fan air filter at home?',
  'What is the best way to cut cooking fumes on a gas stove?',
];

export default function AdvisorPanel({ profile, telemetry }: AdvisorPanelProps) {
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdvisorResult | null>(null);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 4) {
      setError('Please type a question with at least 4 characters.');
      return;
    }

    setIsAsking(true);
    setError(null);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, profile, telemetry }),
      });

      const data = (await res.json()) as { result?: AdvisorResult; error?: string };
      if (!res.ok || !data.result) {
        setError(data.error ?? 'Could not get an answer from the advisor.');
      } else {
        setResult(data.result);
      }
    } catch {
      setError('Network error while contacting the AirWise advisor.');
    } finally {
      setIsAsking(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <section
      id="advisor"
      aria-labelledby="advisor-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <span className="text-xs font-medium text-teal-800">
          Context-Aware Family Q&A · {telemetry.cityName}
        </span>
        <h2 id="advisor-heading" className="mt-1 text-xl font-semibold text-slate-900">
          Ask the Clean-Air Advisor
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Ask about school commutes, mask selection, DIY indoor filtration, or safe outdoor timing for today’s conditions.
        </p>
      </div>

      {/* Quick practical prompts */}
      <div className="mt-4 flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setQuestion(sample);
              void submitQuestion(sample);
            }}
            disabled={isAsking}
            className="min-h-[36px] rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {sample}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        <label htmlFor="advisor-question-input" className="sr-only">
          Ask a question about today’s air quality
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="advisor-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., Should we run our kitchen fan longer tonight?"
            maxLength={400}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'advisor-error' : undefined}
            className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          />
          <button
            type="submit"
            disabled={isAsking}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{isAsking ? 'Thinking...' : 'Ask Advisor'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          id="advisor-error"
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div aria-live="polite">
        {isAsking && (
          <div className="mt-4 space-y-2" aria-busy="true" aria-label="Loading advisor response">
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-50" />
          </div>
        )}

        {!isAsking && result && (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm leading-relaxed text-slate-900">{result.answer}</p>

            <div className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-700">
              <span className="font-semibold text-teal-900">Direct impact: </span>
              {result.directImpactSummary}
            </div>

            {result.quickSteps.length > 0 && (
              <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                {result.quickSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

'use client';

import { useCallback, useState } from 'react';
import type { AdvisorAnswer } from '@/lib/gemini';
import type { AirQualityTelemetry, HouseholdProfile } from '@/lib/types';

/**
 * Controller hook for context-aware Q&A requests against /api/ask.
 */
export function useAdvisorController(
  profile: HouseholdProfile,
  telemetry: AirQualityTelemetry
) {
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdvisorAnswer | null>(null);

  const submitQuestion = useCallback(
    async (text: string) => {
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

        const data = (await res.json()) as { result?: AdvisorAnswer; error?: string };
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
    },
    [profile, telemetry]
  );

  return {
    question,
    setQuestion,
    isAsking,
    error,
    result,
    submitQuestion,
  };
}

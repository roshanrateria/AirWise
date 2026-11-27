'use client';

import { useCallback, useState } from 'react';
import type { CitySearchResult } from '@/lib/telemetry';

/**
 * Controller hook for searching global cities via /api/air-quality?q=...
 */
export function useCitySearchController() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CitySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const submitSearch = useCallback(async () => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchError('Enter at least 2 characters to search a city.');
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/air-quality?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as { results?: CitySearchResult[]; error?: string };
      if (!res.ok) {
        setSearchError(data.error ?? 'Could not search cities.');
        setSearchResults([]);
      } else {
        const list = data.results ?? [];
        setSearchResults(list);
        if (list.length === 0) {
          setSearchError(`No cities found matching "${trimmed}".`);
        }
      }
    } catch {
      setSearchError('City search is temporarily unavailable.');
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery]);

  const clearResults = useCallback(() => {
    setSearchResults([]);
    setSearchQuery('');
    setSearchError(null);
  }, []);

  return {
    searchQuery,
    setSearchQuery,
    searchResults,
    isSearching,
    searchError,
    submitSearch,
    clearResults,
  };
}

'use client';

import { useState } from 'react';
import { MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { CITY_PRESETS } from '@/lib/cities';
import type {
  CommuteMode,
  CookingFuel,
  HeatingType,
  HouseholdProfile,
  SensitiveGroup,
  WindowDraftLevel,
} from '@/lib/types';

interface CitySearchResult {
  id: string;
  cityName: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface HouseholdProfilePanelProps {
  profile: HouseholdProfile;
  onChangeProfile: (next: HouseholdProfile) => void;
  onSelectCity: (city: CitySearchResult) => void;
  onGenerate: () => void;
  isGenerating: boolean;
}

const SENSITIVE_GROUP_OPTIONS: Array<{ id: SensitiveGroup; label: string }> = [
  { id: 'children', label: 'Young Children' },
  { id: 'elderly', label: 'Older Adults' },
  { id: 'asthma', label: 'Asthma / Respiratory' },
  { id: 'pregnant', label: 'Pregnancy' },
  { id: 'outdoor_worker', label: 'Outdoor Commuter' },
];

export default function HouseholdProfilePanel({
  profile,
  onChangeProfile,
  onSelectCity,
  onGenerate,
  isGenerating,
}: HouseholdProfilePanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CitySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function handleCitySearch(e: React.FormEvent) {
    e.preventDefault();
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
        setSearchResults(data.results ?? []);
        if ((data.results ?? []).length === 0) {
          setSearchError(`No cities found matching "${trimmed}".`);
        }
      }
    } catch {
      setSearchError('City search is temporarily unavailable.');
    } finally {
      setIsSearching(false);
    }
  }

  function toggleSensitiveGroup(group: SensitiveGroup) {
    const exists = profile.sensitiveGroups.includes(group);
    const next = exists
      ? profile.sensitiveGroups.filter((g) => g !== group)
      : [...profile.sensitiveGroups, group];
    onChangeProfile({ ...profile, sensitiveGroups: next });
  }

  return (
    <aside
      aria-labelledby="profile-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 id="profile-heading" className="text-base font-semibold text-slate-900">
            Location & Household Context
          </h2>
        </div>
      </div>

      {/* Quick Winter Smog City Presets */}
      <fieldset className="mt-4">
        <legend className="block text-xs font-medium text-slate-600">
          Winter Smog City Presets
        </legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {CITY_PRESETS.map((preset) => {
            const active = profile.cityId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onSelectCity({
                    id: preset.id,
                    cityName: preset.cityName,
                    country: preset.country,
                    latitude: preset.latitude,
                    longitude: preset.longitude,
                  })
                }
                className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset.cityName}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Custom City Search */}
      <form onSubmit={handleCitySearch} className="mt-4">
        <label htmlFor="city-search-input" className="block text-xs font-medium text-slate-600">
          Or Search Any City Worldwide
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="city-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="e.g., Beijing, Milan, Denver"
            aria-invalid={searchError ? true : undefined}
            aria-describedby={searchError ? 'city-search-error' : undefined}
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          />
          <button
            type="submit"
            disabled={isSearching}
            aria-label="Search city"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isSearching ? '...' : 'Find'}</span>
          </button>
        </div>
        {searchError && (
          <p id="city-search-error" role="alert" className="mt-1.5 text-xs text-rose-700">
            {searchError}
          </p>
        )}
        {searchResults.length > 0 && (
          <ul
            aria-label="Matching cities"
            className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50"
          >
            {searchResults.map((city) => (
              <li key={city.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectCity(city);
                    setSearchResults([]);
                    setSearchQuery('');
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  <MapPin className="h-3.5 w-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                  <span className="font-medium text-slate-900">{city.cityName}</span>
                  {city.country && <span className="text-slate-500">· {city.country}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      {/* Household Size & Commute Distance */}
      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        <div>
          <label htmlFor="household-size" className="block text-xs font-medium text-slate-600">
            Household Size
          </label>
          <input
            id="household-size"
            type="number"
            min={1}
            max={12}
            value={profile.householdSize}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                householdSize: Math.min(12, Math.max(1, Number(e.target.value) || 1)),
              })
            }
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          />
        </div>
        <div>
          <label htmlFor="commute-km" className="block text-xs font-medium text-slate-600">
            Daily Travel (km)
          </label>
          <input
            id="commute-km"
            type="number"
            min={0}
            max={150}
            value={profile.commuteDistanceKm}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                commuteDistanceKm: Math.min(150, Math.max(0, Number(e.target.value) || 0)),
              })
            }
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          />
        </div>
      </div>

      {/* Sensitive Groups */}
      <fieldset className="mt-4">
        <legend className="block text-xs font-medium text-slate-600">
          Sensitive Household Members
        </legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SENSITIVE_GROUP_OPTIONS.map((opt) => {
            const active = profile.sensitiveGroups.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSensitiveGroup(opt.id)}
                className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  active
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Commute, Cooking, Heating, Windows */}
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <div>
          <label htmlFor="commute-mode" className="block text-xs font-medium text-slate-600">
            Primary Daily Commute
          </label>
          <select
            id="commute-mode"
            value={profile.commuteMode}
            onChange={(e) =>
              onChangeProfile({ ...profile, commuteMode: e.target.value as CommuteMode })
            }
            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <option value="car_solo">Solo Petrol / Diesel Car</option>
            <option value="car_ev">Electric / Plug-In Hybrid</option>
            <option value="transit">Metro / Bus Transit</option>
            <option value="bike_walk">Walking / Cycling</option>
            <option value="wfh">Work / Study from Home</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <label htmlFor="cooking-fuel" className="block text-xs font-medium text-slate-600">
              Cooking Fuel
            </label>
            <select
              id="cooking-fuel"
              value={profile.cookingFuel}
              onChange={(e) =>
                onChangeProfile({ ...profile, cookingFuel: e.target.value as CookingFuel })
              }
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <option value="gas">Gas Stove</option>
              <option value="induction_electric">Induction / Electric</option>
              <option value="solid_wood_coal">Wood / Charcoal</option>
            </select>
          </div>

          <div>
            <label htmlFor="heating-type" className="block text-xs font-medium text-slate-600">
              Home Heating
            </label>
            <select
              id="heating-type"
              value={profile.heatingType}
              onChange={(e) =>
                onChangeProfile({ ...profile, heatingType: e.target.value as HeatingType })
              }
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <option value="space_heater">Electric Space Heater</option>
              <option value="electric_heat_pump">Heat Pump</option>
              <option value="central_gas">Central Gas Furnace</option>
              <option value="wood_stove">Wood / Pellet Stove</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <label htmlFor="window-seal" className="block text-xs font-medium text-slate-600">
              Window Sealing
            </label>
            <select
              id="window-seal"
              value={profile.windowDraftLevel}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  windowDraftLevel: e.target.value as WindowDraftLevel,
                })
              }
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <option value="sealed">Tight / Weatherstripped</option>
              <option value="moderate">Average Sealing</option>
              <option value="drafty">Drafty / Older Frames</option>
            </select>
          </div>

          <div className="flex items-end">
            <label
              htmlFor="hepa-purifier-toggle"
              className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 hover:bg-slate-100 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700"
            >
              <input
                id="hepa-purifier-toggle"
                type="checkbox"
                checked={profile.hasHepaPurifier}
                onChange={(e) =>
                  onChangeProfile({ ...profile, hasHepaPurifier: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span className="text-xs font-medium">HEPA Air Purifier at Home</span>
            </label>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onGenerate}
        disabled={isGenerating}
        className="mt-5 min-h-[44px] w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        {isGenerating ? 'Generating Tailored Plan...' : 'Apply Profile & Refresh Guidance'}
      </button>
    </aside>
  );
}

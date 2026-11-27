'use client';

import { MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { useCitySearchController } from '@/hooks/useCitySearchController';
import type { CitySelection } from '@/hooks/useAirWiseController';
import { CITY_PRESETS } from '@/lib/cities';
import {
  COMMUTE_MODE_OPTIONS,
  COOKING_FUEL_OPTIONS,
  HEATING_TYPE_OPTIONS,
  SENSITIVE_GROUP_OPTIONS,
  WINDOW_DRAFT_OPTIONS,
} from '@/lib/constants/profileOptions';
import type {
  CommuteMode,
  CookingFuel,
  HeatingType,
  HouseholdProfile,
  SensitiveGroup,
  WindowDraftLevel,
} from '@/lib/types';

interface HouseholdProfilePanelProps {
  profile: HouseholdProfile;
  onChangeProfile: (next: HouseholdProfile) => void;
  onSelectCity: (city: CitySelection) => void;
  onGenerate: () => void;
  isGenerating: boolean;
}

interface SelectFieldProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
}

function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-600">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function HouseholdProfilePanel({
  profile,
  onChangeProfile,
  onSelectCity,
  onGenerate,
  isGenerating,
}: HouseholdProfilePanelProps) {
  const {
    searchQuery,
    setSearchQuery,
    searchResults,
    isSearching,
    searchError,
    submitSearch,
    clearResults,
  } = useCitySearchController();

  function handleCitySearch(e: React.FormEvent) {
    e.preventDefault();
    void submitSearch();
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
                    clearResults();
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

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <SelectField<CommuteMode>
          id="commute-mode"
          label="Primary Daily Commute"
          value={profile.commuteMode}
          options={COMMUTE_MODE_OPTIONS}
          onChange={(commuteMode) => onChangeProfile({ ...profile, commuteMode })}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <SelectField<CookingFuel>
            id="cooking-fuel"
            label="Cooking Fuel"
            value={profile.cookingFuel}
            options={COOKING_FUEL_OPTIONS}
            onChange={(cookingFuel) => onChangeProfile({ ...profile, cookingFuel })}
          />
          <SelectField<HeatingType>
            id="heating-type"
            label="Home Heating"
            value={profile.heatingType}
            options={HEATING_TYPE_OPTIONS}
            onChange={(heatingType) => onChangeProfile({ ...profile, heatingType })}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <SelectField<WindowDraftLevel>
            id="window-seal"
            label="Window Sealing"
            value={profile.windowDraftLevel}
            options={WINDOW_DRAFT_OPTIONS}
            onChange={(windowDraftLevel) => onChangeProfile({ ...profile, windowDraftLevel })}
          />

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

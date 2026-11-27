'use client';

import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  assessWinterInversionRisk,
  classifyUsAqi,
  estimateIndoorPm25,
  findBestVentilationWindow,
} from '@/lib/airQuality';
import type { AirQualityTelemetry, HouseholdProfile } from '@/lib/types';
import Pm25CurveChart from './Pm25CurveChart';

interface TelemetryOverviewProps {
  telemetry: AirQualityTelemetry;
  profile: HouseholdProfile;
  isLoading: boolean;
}

export default function TelemetryOverview({
  telemetry,
  profile,
  isLoading,
}: TelemetryOverviewProps) {
  const aqiInfo = classifyUsAqi(telemetry.usAqi);
  const inversion = assessWinterInversionRisk(
    telemetry.temperatureC,
    telemetry.windSpeedKmh,
    telemetry.pm25
  );
  const ventWindow = findBestVentilationWindow(telemetry.hourly);
  const indoorPm25 = estimateIndoorPm25(telemetry.pm25, profile);

  const StatusIcon =
    aqiInfo.level === 'good'
      ? CheckCircle2
      : aqiInfo.level === 'moderate' || aqiInfo.level === 'sensitive'
      ? AlertTriangle
      : ShieldAlert;

  return (
    <section
      id="conditions"
      aria-labelledby="conditions-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{telemetry.cityName}</span>
            {telemetry.country && (
              <>
                <span aria-hidden="true">·</span>
                <span>{telemetry.country}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {telemetry.source === 'open-meteo-live'
                ? 'Live Open-Meteo telemetry'
                : 'Regional winter baseline'}
            </span>
          </div>
          <h2 id="conditions-heading" className="mt-1 text-xl font-semibold text-slate-900">
            Local Air Quality & Winter Smog Window
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{aqiInfo.guidanceSummary}</p>
        </div>

        <div
          className={`inline-flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 shrink-0 ${aqiInfo.surfaceClass} ${aqiInfo.borderClass} ${aqiInfo.textClass}`}
        >
          <StatusIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <div className="font-mono-tabular text-xs font-medium uppercase tracking-wide">
              US AQI {isLoading ? '...' : telemetry.usAqi}
            </div>
            <div className="text-sm font-semibold leading-tight">{aqiInfo.label}</div>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="border-b border-slate-100 pb-3 lg:border-b-0 lg:border-r lg:pr-4 lg:pb-0">
          <div className="text-xs font-medium text-slate-500">Outdoor PM2.5</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {isLoading ? '—' : telemetry.pm25.toFixed(1)}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular whitespace-nowrap">
            PM10 {telemetry.pm10.toFixed(0)} · NO₂ {telemetry.no2}
          </div>
        </div>

        <div className="border-b border-slate-100 pb-3 lg:border-b-0 lg:border-r lg:pr-4 lg:pb-0">
          <div className="text-xs font-medium text-slate-500">Est. Baseline Indoor PM2.5</div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {isLoading ? '—' : indoorPm25.toFixed(1)}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {profile.hasHepaPurifier ? 'HEPA active' : 'No HEPA filter'} · {profile.windowDraftLevel} seal
          </div>
        </div>

        <div className="lg:border-r lg:border-slate-100 lg:pr-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Wind className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dispersion & Weather</span>
          </div>
          <div className="mt-1 flex items-baseline">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900">
              {isLoading ? '—' : telemetry.windSpeedKmh.toFixed(1)}
            </span>
            <span className="ml-1.5 font-mono text-xs text-slate-500">km/h</span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
            <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {telemetry.temperatureC.toFixed(1)}°C · {telemetry.humidityPct}% RH
            </span>
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">Winter Inversion Risk</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-xl font-semibold ${
                inversion.riskLevel === 'High'
                  ? 'text-rose-700'
                  : inversion.riskLevel === 'Moderate'
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {inversion.riskLevel}
            </span>
            <span className="font-mono-tabular text-xs text-slate-500">
              {inversion.score}/100
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{inversion.reason}</p>
        </div>
      </div>

      <Pm25CurveChart
        cityName={telemetry.cityName}
        hourly={telemetry.hourly}
        ventWindow={ventWindow}
      />
    </section>
  );
}

'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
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
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const [showHourlyTable, setShowHourlyTable] = useState(false);

  const aqiInfo = classifyUsAqi(telemetry.usAqi);
  const inversion = assessWinterInversionRisk(
    telemetry.temperatureC,
    telemetry.windSpeedKmh,
    telemetry.pm25
  );
  const ventWindow = findBestVentilationWindow(telemetry.hourly);
  const indoorPm25 = estimateIndoorPm25(telemetry.pm25, profile);

  const hourly = telemetry.hourly.length > 0 ? telemetry.hourly : [];
  const maxPm25 = Math.max(50, ...hourly.map((h) => h.pm25));

  const StatusIcon =
    aqiInfo.level === 'good'
      ? CheckCircle2
      : aqiInfo.level === 'moderate' || aqiInfo.level === 'sensitive'
      ? AlertTriangle
      : ShieldAlert;

  // Build crisp SVG polyline points for the 24h PM2.5 curve
  const chartWidth = 640;
  const chartHeight = 148;
  const padX = 24;
  const padTop = 14;
  const padBottom = 26;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padTop - padBottom;

  const points = hourly.map((h, idx) => {
    const x = padX + (hourly.length > 1 ? (idx / (hourly.length - 1)) * plotW : plotW / 2);
    const y = padTop + plotH - (h.pm25 / maxPm25) * plotH;
    return { x, y, point: h, idx };
  });

  const polylineStr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Highlight ventilation window band
  const ventStartIdx = hourly.findIndex((h) => h.hourLabel === ventWindow.startLabel);
  const ventEndIdx = hourly.findIndex((h) => h.hourLabel === ventWindow.endLabel);
  const bandStartX =
    ventStartIdx >= 0 && points[ventStartIdx] ? points[ventStartIdx].x : padX + plotW * 0.52;
  const bandEndX =
    ventEndIdx >= 0 && points[ventEndIdx] ? points[ventEndIdx].x : padX + plotW * 0.6;
  const bandWidth = Math.max(24, bandEndX - bandStartX);

  const activePoint = hoveredHourIdx !== null ? points[hoveredHourIdx] : null;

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

      {/* 4-column tabular metric strip */}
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

      {/* 24-Hour Smog Dispersion & Cleanest Ventilation Window Chart */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              24-Hour PM2.5 Curve & Cleanest Ventilation Window
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">{ventWindow.advice}</p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 shrink-0 font-mono-tabular">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Best window: {ventWindow.startLabel} – {ventWindow.endLabel} ({ventWindow.avgPm25} µg/m³)
            </span>
          </div>
        </div>

        {points.length > 0 && (
          <div className="mt-3 relative">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-36 sm:h-40 overflow-visible"
              role="img"
              aria-label={`24-hour PM2.5 concentration curve showing lowest levels between ${ventWindow.startLabel} and ${ventWindow.endLabel}`}
              onMouseLeave={() => setHoveredHourIdx(null)}
            >
              {/* Cleanest ventilation band */}
              <g aria-hidden="true">
                <rect
                  x={bandStartX}
                  y={padTop}
                  width={bandWidth}
                  height={plotH}
                  fill="#0f766e"
                  fillOpacity="0.1"
                  rx="4"
                />
                <text
                  x={bandStartX + bandWidth / 2}
                  y={padTop + 12}
                  textAnchor="middle"
                  className="fill-teal-800 text-[9px] font-medium"
                >
                  Cleanest Air
                </text>
              </g>

              {/* Horizontal reference line at WHO 24h guideline (15 µg/m3) if within range */}
              {[0, 0.5, 1].map((frac) => {
                const y = padTop + plotH * (1 - frac);
                const val = Math.round(maxPm25 * frac);
                return (
                  <g key={frac} aria-hidden="true">
                    <line
                      x1={padX}
                      y1={y}
                      x2={chartWidth - padX}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padX - 4}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* PM2.5 polyline */}
              <polyline
                aria-hidden="true"
                fill="none"
                stroke="#0f766e"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylineStr}
              />

              {/* Interactive hover points */}
              {points.map((p) => (
                <g key={p.idx} aria-hidden="true">
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={hoveredHourIdx === p.idx ? 4.5 : 2}
                    className={
                      hoveredHourIdx === p.idx
                        ? 'fill-teal-700 stroke-white stroke-2'
                        : 'fill-teal-700/60'
                    }
                  />
                  <rect
                    x={p.x - plotW / Math.max(24, points.length) / 2}
                    y={padTop}
                    width={plotW / Math.max(12, points.length)}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredHourIdx(p.idx)}
                  />
                </g>
              ))}

              {/* X-axis tick labels every 4 hours */}
              {points
                .filter((_, idx) => idx % 4 === 0 || idx === points.length - 1)
                .map((p) => (
                  <text
                    key={`lbl-${p.idx}`}
                    aria-hidden="true"
                    x={p.x}
                    y={chartHeight - 6}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {p.point.hourLabel}
                  </text>
                ))}
            </svg>

            {activePoint && (
              <div className="mt-1 flex items-center justify-between text-xs text-slate-600 font-mono-tabular">
                <span>
                  Selected hour: <strong className="text-slate-900">{activePoint.point.hourLabel}</strong>
                </span>
                <span>
                  PM2.5 {activePoint.point.pm25.toFixed(1)} µg/m³ · US AQI {activePoint.point.usAqi} · NO₂{' '}
                  {activePoint.point.no2} µg/m³
                </span>
              </div>
            )}

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                aria-expanded={showHourlyTable}
                aria-controls="hourly-air-table"
                onClick={() => setShowHourlyTable((prev) => !prev)}
                className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                {showHourlyTable ? 'Hide Hourly Table' : 'View Hourly Breakdown'}
              </button>
            </div>

            {showHourlyTable && (
              <div
                id="hourly-air-table"
                className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-slate-200"
              >
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Hourly PM2.5, US AQI, and NO2 breakdown for {telemetry.cityName}
                  </caption>
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Hour
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        PM2.5 (µg/m³)
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        US AQI
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        NO₂ (µg/m³)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-tabular">
                    {hourly.map((row) => (
                      <tr key={row.time} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 text-slate-900">{row.hourLabel}</td>
                        <td className="px-3 py-1.5 text-right text-slate-800">
                          {row.pm25.toFixed(1)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-800">{row.usAqi}</td>
                        <td className="px-3 py-1.5 text-right text-slate-800">{row.no2}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

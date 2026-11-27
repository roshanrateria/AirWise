# AirWise — Urban Air Quality Assistant

[![Watch Demo on YouTube](https://img.shields.io/badge/YouTube-Watch%20Demo-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/h3cPTRMrOv8)
[![Challenge 6](https://img.shields.io/badge/Challenge%206-Urban%20Air%20Quality%20Assistant-0F766E?style=for-the-badge)](https://youtu.be/h3cPTRMrOv8)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Gemini 3.1 Flash Lite](https://img.shields.io/badge/Gemini-3.1%20Flash%20Lite-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

**Chosen Vertical:** `[Challenge 6] Urban Air Quality Assistant`  
**Demo Video:** [Watch the walkthrough on YouTube](https://youtu.be/h3cPTRMrOv8)

AirWise is a GenAI-powered decision assistant built to help families and urban neighborhoods navigate severe winter smog and urban air pollution. Rather than showing raw AQI numbers in isolation, AirWise combines real-time local atmospheric telemetry with household context to generate tailored **low-emission daily routines**, **indoor air quality hacks**, and **sustainable alternatives**—while clearly explaining and quantifying the direct health and emissions impact of every choice.

---

## 1. Problem Statement Alignment

Winter urban smog is amplified by **thermal inversions** (cold surface air trapped beneath warmer upper air under calm winds), morning and evening traffic peaks, residential heating, and indoor cooking combustion. Families need answers to concrete daily questions:
- *When is the briefest, cleanest window to air out our home?*
- *Which indoor hacks meaningfully cut fine particulates (`PM2.5`) and nitrogen dioxide (`NO₂`) on a budget?*
- *What happens to our family's exposure and neighborhood emissions if we shift our commute, stove, or appliance timing?*

AirWise bridges atmospheric data and everyday family decisions in one accessible workspace.

---

## 2. Approach & Logic

AirWise separates **deterministic environmental math** from **contextual GenAI synthesis**:

### A. Deterministic Atmospheric & Exposure Engine (`lib/airQuality.ts`)
Pure, side-effect-free TypeScript functions compute grounded physical indicators before any prompt is sent to the model:
- **US EPA AQI Classification (`classifyUsAqi`)**: Maps `0–500+` US AQI values into standardized EPA tiers (`Good` through `Hazardous`) with accessible text labels, contrast pairings, and baseline health guidance.
- **Winter Thermal Inversion Risk (`assessWinterInversionRisk`)**: Scores street-level pollutant trapping (`0–100`, `Low` / `Moderate` / `High`) from ambient wind speed (`km/h`), surface temperature (`°C`), and fine particulate concentration (`PM2.5`).
- **2-Hour Cleanest Ventilation Window (`findBestVentilationWindow`)**: Slides a 2-hour window across the 24-hour hourly forecast to pinpoint the lowest-`PM2.5` afternoon mixing trough (or warns families to keep windows sealed all day if minimum `PM2.5` remains above `90 µg/m³`).
- **Indoor `PM2.5` Infiltration Estimator (`estimateIndoorPm25`)**: Models baseline indoor `PM2.5` from outdoor concentration, window sealing factor (`0.42` tight, `0.62` moderate, `0.80` drafty), indoor combustion spikes (induction vs. gas vs. solid fuel; heat pump vs. gas vs. wood stove), and HEPA filtration attenuation (`0.48` multiplier).
- **Direct Impact Ledger (`calculateHouseholdImpact`)**: Uses a diminishing-returns multiplicative exposure model ($1 - \prod_i (1 - r_i)$, capped at `85%`) across committed actions to calculate live indoor `PM2.5` reduction (`µg/m³` and `%`), daily/monthly `kg CO₂e` avoided, `mg PM2.5` emissions prevented, and a 10-household neighborhood block multiplier.

### B. Cost- and Latency-Optimized GenAI Layer (`lib/gemini.ts`)
- **Cheapest & Fastest Model Selection**: Uses **`gemini-3.1-flash-lite`** via the `@google/genai` SDK on the server side (`User-Agent: aistudio-build`), with bounded `maxOutputTokens` (`1600` for structured action plans, `600` for Q&A) and `14s` per-attempt timeouts. If `gemini-3.1-flash-lite` encounters transient `503` / `429` spikes, `withModelFallback` retries with backoff and falls back cleanly to `gemini-4-hydrogen` (`ThinkingLevel.LOW`) while surfacing human-readable status messages on failure.
- **Prompt Engineering for High Quality on Lite Models**: Instead of asking open-ended questions, `/api/guidance` injects pre-computed atmospheric metrics (`US AQI`, `PM2.5`, `PM10`, `NO₂`, wind, temperature, inversion risk score, cleanest 2-hour window, estimated indoor `PM2.5`) alongside the family's exact profile into a strict JSON `responseSchema` (`Type.OBJECT`). The model outputs 6 non-generic actions across `routine`, `indoor`, and `alternative`, each paired with explicit **Direct Impact**, **Health Benefit**, **Emissions Cut**, and quantitative estimates.

---

## 3. MVC Architecture & How the Solution Works

```text
Views (components/ & thin app/api/* adapters)
 ├── AirWiseWorkspace        ──▶ Declarative workspace layout wired to useAirWiseController
 ├── HouseholdProfilePanel   ──▶ City presets, search & household inputs (useCitySearchController)
 ├── TelemetryOverview       ──▶ US AQI readout, inversion score + Pm25CurveChart & hourly table
 ├── GuidanceSection         ──▶ ARIA category tabs + modular GuidanceActionCard grid
 ├── ImpactLedger            ──▶ Real-time exposure drop, CO2e & PM2.5 avoided, 10-home ripple
 └── AdvisorPanel            ──▶ Context-aware Q&A wired to useAdvisorController

Controllers (hooks/ & lib/controllers/)
 ├── hooks/useAirWiseController.ts      ──▶ Client state, async race guards & storage orchestration
 ├── hooks/useCitySearchController.ts   ──▶ City lookup controller
 ├── hooks/useAdvisorController.ts      ──▶ Contextual Q&A controller
 └── lib/controllers/apiController.ts   ──▶ Next.js HTTP request controllers (GET / POST handlers)

Models, Validators & Services (lib/)
 ├── lib/domain/airQualityEngine.ts     ──▶ Pure AQI, inversion, ventilation, indoor & impact math
 ├── lib/validators/payloadSanitizers.ts──▶ Strict input & localStorage schema validation
 ├── lib/storage/workspaceStorage.ts    ──▶ Safe browser storage repository
 ├── lib/telemetry.ts                   ──▶ Open-Meteo normalization, baseline fallback & LRU TelemetryCache
 └── lib/gemini.ts                      ──▶ Server-only Gemini 3.1 Flash Lite client, retry/fallback & schemas
```

### End-to-End Flow
1. **Location & Context**: Select a winter-smog preset (`New Delhi`, `Lahore`, `Salt Lake City`, `Kraków`, `London`) or search any city worldwide via `/api/air-quality?q=...`. Configure household size, sensitive members, commute mode/distance, cooking fuel, heating system, window sealing, and HEPA status.
2. **Live Telemetry & Smog Window**: `/api/air-quality` fetches hourly `PM2.5`, `US AQI`, `NO₂`, `O₃`, temperature, wind speed, and humidity from Open-Meteo (with a 5-minute bounded cache and regional winter baseline fallback if external APIs are unreachable).
3. **Tailored Plan & Commitments**: `/api/guidance` generates 6 targeted recommendations. Committing actions updates the **Direct Impact Ledger** immediately in the browser.
4. **Contextual Advisor**: `/api/ask` answers specific day-to-day family questions grounded in the selected city's live readings.

---

## 4. Engineering Quality: Security, Efficiency & Accessibility

- **Security**:
  - `GEMINI_API_KEY` is accessed strictly in server-side modules (`lib/gemini.ts`) and never exposed to client bundles.
  - All API routes wrap JSON parsing safely (`400 Bad Request` on malformed payloads) and validate/clamp all inputs using `sanitizeHouseholdProfile` and `sanitizeTelemetry` in `lib/airQuality.ts`.
  - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) are configured in `next.config.ts`.
  - `localStorage` hydration passes through `sanitizeHouseholdProfile` and `sanitizeGuidancePlan` to prevent crashes from corrupted or partial browser state.
- **Efficiency**:
  - Uses `gemini-3.1-flash-lite` with compact structured prompts, JSON `responseSchema`, and `maxOutputTokens` caps to minimize token cost and latency.
  - Caches Open-Meteo telemetry responses for 5 minutes (`TelemetryCache` in `lib/telemetry.ts`, bounded LRU 100-entry `Map`) and guards client async updates with sequence counters to avoid stale renders.
- **Accessibility**:
  - Includes a `Skip to main content` link, `aria-live="polite"` status announcements, semantic `<fieldset>`/`<legend>` groupings, and full `role="tablist"` / `role="tab"` / `role="tabpanel"` keyboard arrow navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`).
  - Never signals air quality state by color alone (every AQI tier pairs color with an icon and explicit text label).
  - Supplements the 24-hour SVG chart with an expandable, keyboard-accessible **Hourly Breakdown** data table (`View Hourly Breakdown`).

---

## 5. Assumptions Made

- **Air Quality & Weather Telemetry**: Open-Meteo provides free, unauthenticated global air quality and weather forecasts; when external network access is unavailable, deterministic winter diurnal curves are used and clearly labeled as `Regional winter baseline`.
- **Indoor Exposure Model**: Indoor `PM2.5` estimates rely on standardized infiltration factors (`0.42–0.80`), additive indoor combustion offsets, and a `0.48` HEPA reduction multiplier to show consistent directional impact rather than replacing calibrated physical air monitors.
- **Estimated Action Savings**: Quantitative impact numbers (`exposureReductionPct`, `co2eSavedKgPerDay`, `pm25AvoidedMgPerDay`) are bounded estimates tailored to the household's fuel and commute profile for planning and educational comparison.
- **Local-First Privacy**: Profiles, plans, and commitments persist locally in browser `localStorage` without requiring accounts or server-side PII storage.

---

## 6. Verification & Local Setup

### Prerequisites
- Node.js 20+
- A Gemini API key set as `GEMINI_API_KEY` in `.env.local` (or configured via AI Studio Secrets).

### Commands
```bash
# Install dependencies
npm install

# Run automated test suite (25 tests across air quality math, presets, telemetry, storage, Gemini helpers, and API controllers)
npm test

# Run TypeScript type check & ESLint
npm run typecheck
npm run lint

# Build for production
npm run build

# Start development server on http://localhost:3000
npm run dev
```

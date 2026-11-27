# AirWise — Urban Air Quality Assistant

**Chosen Vertical:** `[Challenge 6] Urban Air Quality Assistant`

AirWise is a GenAI-powered decision assistant built for families and urban neighborhoods navigating severe winter smog and urban air pollution. It combines real-time local air quality and weather telemetry with household context to deliver actionable low-emission daily routines, indoor air quality hacks, and sustainable alternatives—while quantifying the direct health and emissions impact of every choice.

---

## Approach & Logic

Winter urban smog is driven by **thermal inversions** (cold surface air trapped under a warmer layer during calm winds) combined with morning/evening traffic peaks, gas/solid-fuel cooking, and residential heating. Generic AQI numbers alone do not tell a family *when* to open windows, *what* to change indoors, or *how much* a commute or stove swap reduces exposure and emissions.

AirWise solves this in two coordinated layers:

1. **Deterministic Atmospheric & Exposure Modeling (`lib/airQuality.ts`)**
   - **US EPA AQI Classification (`classifyUsAqi`)**: Maps live US AQI values into standardized risk tiers with plain-language protective guidance.
   - **Winter Thermal Inversion Risk (`assessWinterInversionRisk`)**: Evaluates wind speed, ambient temperature, and fine particulate concentration (`PM2.5`) to score how strongly pollutants are trapped at street level (`Low`, `Moderate`, `High`).
   - **2-Hour Cleanest Ventilation Window (`findBestVentilationWindow`)**: Scans the 24-hour hourly forecast to locate the lowest average `PM2.5` window so families know the safest time to briefly cross-ventilate—or when to keep windows closed all day.
   - **Indoor PM2.5 Infiltration Estimator (`estimateIndoorPm25`)**: Models indoor particulate levels using outdoor `PM2.5`, window sealing quality, indoor combustion sources (gas vs. induction vs. solid fuel; heating type), and HEPA filtration.
   - **Direct Impact Ledger (`calculateHouseholdImpact`)**: Applies diminishing-returns multiplicative exposure reduction across committed household actions and aggregates daily/monthly `CO₂e` avoided (`kg`), local `PM2.5` emissions prevented (`mg/day`), and a 10-household neighborhood multiplier.

2. **Cost- and Latency-Optimized GenAI Guidance (`lib/gemini.ts`)**
   - Uses **`gemini-3.1-flash-lite`** (the fastest, lowest-cost Gemini model) exclusively on the server side via `@google/genai`.
   - **Structured Prompt Engineering**: Rather than open-ended prose, `/api/guidance` injects exact numerical telemetry (city, `PM2.5`, `NO₂`, wind, temperature, inversion risk score, cleanest 2-hour window, and estimated indoor `PM2.5`) alongside the family's profile (household size, sensitive groups, commute mode/distance, cooking fuel, heating type, HEPA status, window draft level) into a strict JSON `responseSchema`.
   - Every generated recommendation is constrained to 3 practical categories (`routine`, `indoor`, `alternative`) and must explicitly explain its **Direct Impact**, **Health Benefit**, and **Emissions Cut**.
   - `/api/ask` provides a context-aware Q&A advisor so families can ask specific everyday questions (e.g., school sports timing, DIY Corsi-Rosenthal box-fan filters, gas stove exhaust timing).

---

## How the Solution Works

1. **Select City & Household Profile**: Choose from winter-smog presets (New Delhi, Lahore, Salt Lake City, Kraków, London) or search any city worldwide via Open-Meteo Geocoding (`/api/air-quality?q=...`). Configure household size, sensitive members, commute, cooking fuel, heating type, window sealing, and HEPA purifier status (persisted in `localStorage`).
2. **Inspect Live Telemetry & 24h Curve**: `/api/air-quality` fetches live `US AQI`, `PM2.5`, `PM10`, `NO₂`, `O₃`, temperature, wind speed, humidity, and a 24-hour hourly forecast from Open-Meteo (with regional winter baseline fallback if external APIs are unreachable).
3. **Review Tailored Plan & Commit Actions**: `/api/guidance` calls `gemini-3.1-flash-lite` to generate 6 targeted actions across Daily Routine, Indoor Air Hacks, and Sustainable Alternatives.
4. **Track Direct Impact**: Committing actions updates the **Direct Impact Ledger** in real time, showing estimated indoor `PM2.5` reduction (`µg/m³` and `%`), `kg CO₂e` saved, `mg PM2.5` avoided, and neighborhood ripple impact.

---

## Assumptions Made

- **Telemetry Source**: Open-Meteo Air Quality and Weather APIs provide free, unauthenticated global hourly forecasts; if external requests fail or are offline, deterministic winter baseline curves are used and clearly labeled in the UI.
- **Exposure Modeling**: Indoor `PM2.5` estimates use simplified infiltration coefficients (`0.42` sealed, `0.62` moderate, `0.80` drafty), additive indoor cooking/heating spikes, and a `0.48` HEPA CADR multiplier to provide consistent directional comparisons rather than calibrated sensor measurements.
- **Privacy & Persistence**: Household profiles and action commitments are stored locally in the browser (`localStorage`) with no user login required; `GEMINI_API_KEY` remains strictly server-side in Next.js API routes.

---

## Running Locally & Testing

```bash
npm install
npx --yes tsx --test lib/airQuality.test.ts
npm run lint
npm run build
npm run dev
```

Set `GEMINI_API_KEY` in `.env.local` (or Secrets in AI Studio) for live Gemini 3.1 Flash Lite guidance and advisor Q&A.

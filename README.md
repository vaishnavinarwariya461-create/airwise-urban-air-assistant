# AirWise — Urban Air Quality Assistant (Challenge 6)

## Chosen Vertical
**Challenge 6: Urban Air Quality Assistant** — A GenAI-powered assistant helping families and neighborhoods navigate severe winter smog and urban air pollution through low-emission daily routines, practical indoor air quality hacks, sustainable alternatives, and transparent impact modeling.

## Approach & Logic
Winter air pollution episodes are driven by cold surface temperatures and low wind speeds that create **thermal inversions**, trapping PM2.5, PM10, and traffic NO₂ close to street level during morning and evening rush hours. Generic "stay indoors" alerts fail families who still have school runs, cooking routines, and tight budgets.

AirWise combines three layers of decision-making:
1. **Live & Scenario Atmospheric Context (`src/lib/airQuality.ts`, `/api/air-quality`)**:
   - Fetches real-time city telemetry (US AQI, PM2.5, PM10, NO₂, O₃, 24-hour diurnal curve, temperature, wind speed) via Open-Meteo Geocoding, Air Quality, and Forecast APIs, alongside 6 curated winter-smog city baselines (New Delhi, Lahore, Salt Lake City, Milan, Beijing, London).
   - Computes **Thermal Inversion Risk** (`Low` / `Moderate` / `High` / `Severe`) and identifies the **lowest-PM2.5 2-hour daytime ventilation window** vs. hours requiring sealed windows.
2. **Household-Tailored GenAI Action Planning (`/api/assistant/plan`, `/api/assistant/chat`)**:
   - Uses `@google/genai` (`gemini-4-hydrogen`) strictly on the Express backend with structured JSON schemas (`responseSchema`) grounded in the city's live pollutant mix and the family's profile (sensitive groups, commute mode, home filtration setup, daily constraints).
   - Generates concrete recommendations across three pillars: **Low-Emission Daily Routines**, **Indoor Air Quality Hacks**, and **Sustainable Alternatives**, paired with a context-aware multi-turn Urban Air Advisor.
3. **Direct Choice-to-Outcome Impact Ledger (`calculateAdoptedImpact`)**:
   - Calculates combined personal PM2.5 exposure reduction using a diminishing-returns multiplicative model (capped at 82%) and translates it into estimated indoor `µg/m³` saved.
   - Tracks daily household `kg CO₂e` and `g PM2.5` avoided, plus a **90-Day Neighborhood Multiplier** slider showing how 1 to 1,000 adopting households reduce winter smog loads collectively.

## How the Solution Works
- **Frontend**: React 19 + TypeScript + Tailwind CSS (`src/components/*`), designed with accessible semantic HTML, `tabular-nums` telemetry, non-hue-only severity indicators, and `prefers-reduced-motion` support.
- **Backend**: Express + Vite server (`server.ts`) enforcing server-only `GEMINI_API_KEY` handling, input validation/sanitization, TTL caching on Open-Meteo calls, and SSRF-safe allowlisted API endpoints.
- **Testing**: Deterministic unit tests (`src/lib/airQuality.test.ts`) built with `node:test` covering AQI severity classification, inversion risk scoring, ventilation window selection, diminishing-returns impact math, and input validation.

## Assumptions Made
- **Indoor Baseline Infiltration**: Unmitigated urban indoor PM2.5 during winter smog episodes is modeled at `0.68 × outdoor PM2.5`, reflecting typical residential building infiltration without active HEPA filtration.
- **Diminishing-Returns Protection**: Overlapping personal protective actions (e.g., sealing windows + HEPA filtration + N95 masks) combine multiplicatively rather than additively to avoid unrealistic >100% reduction claims.
- **Household Scaling**: Emission savings scale moderately with household size (`0.7 + 0.3 × (householdSize / 3)`), recognizing shared trips and shared home heating/cooking baselines.
- **Health Disclaimer**: Recommendations provide environmental and behavioral decision support and do not replace clinical advice for asthma or acute respiratory distress.

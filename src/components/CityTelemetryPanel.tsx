import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Search,
  ShieldAlert,
  ThermometerSnowflake,
  Wind,
} from 'lucide-react';
import type { AirQualitySnapshot } from '../types/airQuality';
import {
  CITY_PRESETS,
  estimateVentilationWindow,
  getAqiSeverity,
} from '../lib/airQuality';
import { DiurnalSmogChart } from './DiurnalSmogChart';

interface CityTelemetryPanelProps {
  airQuality: AirQualitySnapshot;
  isLoadingCity: boolean;
  cityError: string | null;
  onSearchCity: (cityName: string) => void;
  onSelectPreset: (preset: AirQualitySnapshot) => void;
}

export const CityTelemetryPanel: React.FC<CityTelemetryPanelProps> = ({
  airQuality,
  isLoadingCity,
  cityError,
  onSearchCity,
  onSelectPreset,
}) => {
  const [query, setQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const severity = getAqiSeverity(airQuality.usAqi);
  const ventilation = estimateVentilationWindow(airQuality.hourly);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length >= 2) {
      onSearchCity(query.trim());
    }
  };

  const SeverityIcon =
    severity.level === 'good'
      ? CheckCircle2
      : severity.level === 'moderate' || severity.level === 'unhealthy_sensitive'
        ? AlertTriangle
        : ShieldAlert;

  return (
    <section
      id="overview"
      aria-labelledby="overview-heading"
      aria-busy={isLoadingCity}
      className="scroll-mt-20 border-b border-slate-200 bg-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Hero Intro & City Search Bar */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between pb-6 border-b border-slate-200">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide uppercase text-teal-800">
              Winter Smog &amp; Urban Air Quality Assistant
            </p>
            <h1
              id="overview-heading"
              className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance"
            >
              Practical protection and lower-emission routines for your family
            </h1>
            <p className="mt-2.5 text-base leading-relaxed text-slate-600">
              Monitor live particulate levels and thermal inversions in your city, generate a tailored household plan, and see exactly how each habit protects lung health and cuts neighborhood emissions.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md shrink-0"
            role="search"
            aria-label="Search city air quality"
          >
            <label htmlFor="city-search-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Look up live city air quality
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="city-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter city (e.g., Delhi, Milan, Salt Lake City)"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingCity || query.trim().length < 2}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                {isLoadingCity ? 'Checking...' : 'Check City'}
              </button>
            </div>
            {cityError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                {cityError}
              </p>
            )}
          </form>
        </div>

        {/* Curated Winter Smog City Scenarios */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Winter smog scenarios:
          </span>
          {CITY_PRESETS.map((preset) => {
            const isActive =
              preset.city.toLowerCase() === airQuality.city.toLowerCase() &&
              airQuality.source === 'scenario-baseline';
            return (
              <button
                key={preset.city}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {preset.city}
              </button>
            );
          })}
        </div>

        {/* Main Telemetry Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          {/* Left Column: Atmospheric Visual + AQI Severity Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
            <div className="relative h-48 sm:h-52 w-full bg-slate-200 overflow-hidden">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_winter_inversion_1795840120847.jpg"
                  alt="Winter urban neighborhood under a low-lying atmospheric thermal inversion layer"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-700 via-slate-600 to-teal-900 text-white/90">
                  <Wind className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                <div className="flex items-center gap-1.5 text-xs text-slate-200">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {airQuality.city}
                    {airQuality.region ? `, ${airQuality.region}` : ''}
                    {airQuality.country ? ` · ${airQuality.country}` : ''}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  {airQuality.observedAt}
                </p>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    US Air Quality Index
                  </span>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span
                      data-testid="aqi-value"
                      className="font-mono text-5xl font-semibold tracking-tight text-slate-900 tabular-nums"
                    >
                      {airQuality.usAqi}
                    </span>
                    <span className="font-mono text-xs uppercase text-slate-500">
                      US AQI
                    </span>
                  </div>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${severity.surfaceClass} ${severity.borderClass} ${severity.textClass}`}
                >
                  <SeverityIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{severity.shortCode}</span>
                </div>
              </div>

              <div>
                <p className={`text-sm font-semibold ${severity.textClass}`}>
                  {severity.label}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {severity.guidance}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <ThermometerSnowflake className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="text-slate-500">Surface Temp</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums">
                      {airQuality.temperatureC.toFixed(1)} °C
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Wind className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="text-slate-500">Inversion Risk</span>
                    <p className="font-mono font-semibold text-slate-900 tabular-nums">
                      {airQuality.inversionRisk} · {airQuality.windSpeedKmh} km/h
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Pollutant Telemetry Strip + 24h Diurnal Curve */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Pollutant Breakdown &amp; 24-Hour Smog Window
                </h2>
                <span className="text-xs text-slate-500">
                  Concentrations in µg/m³ · Hover or use arrow keys to inspect hour
                </span>
              </div>

              {/* 4-Column Pollutant Strip */}
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 pb-5 border-b border-slate-200">
                <div>
                  <span className="text-xs font-medium text-slate-500">Fine PM2.5</span>
                  <div className="mt-1 flex items-baseline">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {airQuality.pm25.toFixed(1)}
                    </span>
                    <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">WHO 24h limit: 15</p>
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500">Coarse PM10</span>
                  <div className="mt-1 flex items-baseline">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {airQuality.pm10.toFixed(1)}
                    </span>
                    <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">Road dust &amp; soot</p>
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500">Traffic NO₂</span>
                  <div className="mt-1 flex items-baseline">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {airQuality.no2.toFixed(1)}
                    </span>
                    <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">Tailpipe &amp; heating</p>
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-500">Ground O₃</span>
                  <div className="mt-1 flex items-baseline">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {airQuality.o3.toFixed(1)}
                    </span>
                    <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">Photochemical ozone</p>
                </div>
              </div>
            </div>

            <DiurnalSmogChart
              city={airQuality.city}
              hourly={airQuality.hourly}
              ventilation={ventilation}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

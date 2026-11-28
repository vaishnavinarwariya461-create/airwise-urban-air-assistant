import React, { useState } from 'react';
import type { ActionRecommendation } from '../types/airQuality';
import { calculateAdoptedImpact } from '../lib/airQuality';

interface ImpactLabSectionProps {
  actions: ActionRecommendation[];
  adoptedIds: string[];
  outdoorPm25: number;
  householdSize: number;
  cityName: string;
}

export const ImpactLabSection: React.FC<ImpactLabSectionProps> = ({
  actions,
  adoptedIds,
  outdoorPm25,
  householdSize,
  cityName,
}) => {
  const [communityHouseholds, setCommunityHouseholds] = useState(150);

  const summary = calculateAdoptedImpact(
    actions,
    adoptedIds,
    outdoorPm25,
    householdSize,
    communityHouseholds,
  );

  const baselineIndoorPm25 = Math.round(Math.max(5, outdoorPm25) * 0.68 * 10) / 10;

  return (
    <section
      id="impact-lab"
      aria-labelledby="impact-lab-heading"
      className="scroll-mt-20 border-y border-slate-200 bg-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-teal-800">
              Transparent Choice-to-Outcome Ledger
            </p>
            <h2
              id="impact-lab-heading"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900"
            >
              Direct Impact of Your Family &amp; Neighborhood Choices
            </h2>
          </div>
          <p className="text-xs text-slate-600 tabular-nums">
            Based on {summary.adoptedCount} adopted {summary.adoptedCount === 1 ? 'routine' : 'routines'} in {cityName}
          </p>
        </div>

        {/* 4-Column Personal & Household Metrics */}
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <span className="text-xs font-medium text-slate-500">
              Personal PM2.5 Exposure Drop
            </span>
            <div className="mt-1.5 flex items-baseline">
              <span
                data-testid="impact-reduction-pct"
                className="font-mono text-3xl font-semibold text-teal-800 tabular-nums"
              >
                {summary.personalExposureReductionPct}%
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Combined diminishing-returns shield across your adopted indoor and commute habits.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <span className="text-xs font-medium text-slate-500">
              Est. Indoor Air Concentration
            </span>
            <div className="mt-1.5 flex items-baseline">
              <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {summary.estimatedIndoorPm25.toFixed(1)}
              </span>
              <span className="ml-1.5 font-mono text-xs text-slate-500">µg/m³</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
              Down from ~{baselineIndoorPm25.toFixed(1)} µg/m³ unmitigated indoor air (-{summary.pm25DoseAvoidedUgM3.toFixed(1)} µg/m³).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <span className="text-xs font-medium text-slate-500">
              Household CO₂e Avoided
            </span>
            <div className="mt-1.5 flex items-baseline">
              <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {summary.householdCo2eSavedKgPerDay.toFixed(1)}
              </span>
              <span className="ml-1.5 font-mono text-xs text-slate-500">kg / day</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Scaled for a {householdSize}-person household shifting trips and energy use.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
            <span className="text-xs font-medium text-slate-500">
              Direct Soot &amp; Dust Prevented
            </span>
            <div className="mt-1.5 flex items-baseline">
              <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {summary.householdPm25AvoidedGramsPerDay.toFixed(1)}
              </span>
              <span className="ml-1.5 font-mono text-xs text-slate-500">g PM2.5 / day</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              Tailpipe, brake dust, and open-combustion particulates kept out of local streets.
            </p>
          </div>
        </div>

        {/* Community Scale Simulator */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Neighborhood Collective Impact (90-Day Winter Season)
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                When apartment blocks, schools, and resident associations adopt these low-emission habits together, local stagnant smog spikes soften noticeably.
              </p>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <label htmlFor="community-households-slider">
                    Participating neighborhood households
                  </label>
                  <span className="font-mono font-semibold text-teal-800 tabular-nums">
                    {communityHouseholds} households
                  </span>
                </div>
                <input
                  id="community-households-slider"
                  type="range"
                  min={1}
                  max={1000}
                  step={1}
                  value={communityHouseholds}
                  aria-valuetext={`${communityHouseholds} households`}
                  onChange={(e) => setCommunityHouseholds(Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-600 mt-1">
                  <span>1 home</span>
                  <span>250 homes</span>
                  <span>500 homes</span>
                  <span>1,000 homes</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 shrink-0 lg:w-[420px]">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs font-medium text-slate-500">
                  90-Day Community CO₂e Saved
                </span>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {summary.communityCo2eSavedKgPer90Days.toLocaleString()} kg
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Equivalent to ~{Math.round(summary.communityCo2eSavedKgPer90Days / 4.6)} car-free urban days
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs font-medium text-slate-500">
                  90-Day Primary PM2.5 Avoided
                </span>
                <p className="mt-1 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
                  {summary.communityPm25AvoidedKgPer90Days.toLocaleString()} kg
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Fine soot prevented from entering winter inversions
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

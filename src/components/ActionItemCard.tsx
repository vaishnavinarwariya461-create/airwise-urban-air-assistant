import React from 'react';
import { Check, Home, Leaf, Wind } from 'lucide-react';
import { ACTION_CATEGORY_LABELS } from '../lib/planExport';
import type { ActionRecommendation } from '../types/airQuality';

interface ActionItemCardProps {
  action: ActionRecommendation;
  isAdopted: boolean;
  onToggleAdopt: (id: string) => void;
}

/**
 * Renders an individual smog protection or emission-reduction recommendation with personal and community impact metrics.
 */
export const ActionItemCard: React.FC<ActionItemCardProps> = ({
  action,
  isAdopted,
  onToggleAdopt,
}) => {
  const CategoryIcon =
    action.category === 'routine'
      ? Wind
      : action.category === 'indoor_hack'
        ? Home
        : Leaf;

  return (
    <article
      className={`p-5 sm:p-6 transition-colors ${
        isAdopted ? 'bg-teal-50/35' : 'bg-white'
      }`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex-1 min-w-0">
          {/* Unboxed Metadata Line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-medium text-teal-800">
              <CategoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {ACTION_CATEGORY_LABELS[action.category]}
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              <span aria-hidden="true" className="mr-2 text-slate-400">·</span>
              {action.timeframe}
            </span>
            <span className="whitespace-nowrap">
              <span aria-hidden="true" className="mr-2 text-slate-400">·</span>
              {action.difficulty}
            </span>
          </div>

          <h3 className="mt-1.5 font-display text-lg font-semibold text-slate-900">
            {action.title}
          </h3>

          <ul className="mt-2.5 space-y-1.5 text-sm text-slate-700 list-disc pl-5">
            {action.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>

          {/* Direct Impact Explanation Grid */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Personal Health Impact
                </span>
                <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                  -{action.pm25ExposureReductionPct}% PM2.5 inhaled
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {action.personalImpactSummary}
              </p>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Community Emission Impact
                </span>
                <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                  {action.co2eSavedKgPerDay} kg CO₂e · {action.pm25EmissionsAvoidedGramsPerDay} g PM2.5/day
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {action.communityImpactSummary}
              </p>
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center lg:pt-1">
          <button
            type="button"
            aria-pressed={isAdopted}
            onClick={() => onToggleAdopt(action.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
              isAdopted
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            {isAdopted && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{isAdopted ? 'Adopted in Routine' : 'Adopt in Routine'}</span>
          </button>
        </div>
      </div>
    </article>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Home,
  Leaf,
  RefreshCw,
  Search,
  Wind,
} from 'lucide-react';
import type {
  ActionCategory,
  ActionRecommendation,
  TailoredActionPlan,
} from '../types/airQuality';

interface ActionPlanSectionProps {
  plan: TailoredActionPlan | null;
  adoptedIds: string[];
  isGenerating: boolean;
  planError: string | null;
  isAiGenerated: boolean;
  onToggleAdopt: (id: string) => void;
  onAdoptAll: (ids: string[]) => void;
  onRegenerate: () => void;
}

type CategoryFilter = 'all' | ActionCategory;

const CATEGORY_LABELS: Record<ActionCategory, string> = {
  routine: 'Low-Emission Routine',
  indoor_hack: 'Indoor Air Hack',
  sustainable_alt: 'Sustainable Alternative',
};

export const ActionPlanSection: React.FC<ActionPlanSectionProps> = ({
  plan,
  adoptedIds,
  isGenerating,
  planError,
  isAiGenerated,
  onToggleAdopt,
  onAdoptAll,
  onRegenerate,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtrationImgFailed, setFiltrationImgFailed] = useState(false);

  const actions = plan?.actions ?? [];
  const adoptedSet = useMemo(() => new Set(adoptedIds), [adoptedIds]);

  const filteredActions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return actions.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.personalImpactSummary.toLowerCase().includes(q) ||
        item.communityImpactSummary.toLowerCase().includes(q) ||
        item.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [actions, filter, searchTerm]);

  const handleDownloadPlan = () => {
    if (!plan) return;
    const lines = [
      `AirWise Family Winter Smog Plan — ${plan.city}`,
      `Generated: ${plan.generatedAt}`,
      '',
      `Briefing: ${plan.summary}`,
      `Ventilation Window: ${plan.ventilationVerdict}`,
      '',
      'Recommended Actions:',
      ...plan.actions.map((a, idx) => {
        const adoptedMark = adoptedSet.has(a.id) ? '[ADOPTED]' : '[OPTIONAL]';
        return [
          `${idx + 1}. ${adoptedMark} ${a.title} (${CATEGORY_LABELS[a.category]} · ${a.timeframe})`,
          ...a.steps.map((s) => `   - ${s}`),
          `   Personal impact: ${a.personalImpactSummary} (-${a.pm25ExposureReductionPct}% PM2.5 exposure)`,
          `   Community impact: ${a.communityImpactSummary} (${a.co2eSavedKgPerDay} kg CO2e/day, ${a.pm25EmissionsAvoidedGramsPerDay} g PM2.5/day avoided)`,
          '',
        ].join('\n');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airwise-plan-${plan.city.toLowerCase().replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="action-plan"
      aria-labelledby="action-plan-heading"
      className="scroll-mt-20 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>{isAiGenerated ? 'Gemini Tailored Guidance' : 'Baseline Smog Protocol'}</span>
            {plan && (
              <>
                <span aria-hidden="true">·</span>
                <span>{plan.city}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{plan.generatedAt}</span>
              </>
            )}
          </div>
          <h2
            id="action-plan-heading"
            className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900"
          >
            Daily Smog Action Plan &amp; Indoor Hacks
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onAdoptAll(actions.map((a) => a.id))}
            disabled={actions.length === 0 || isGenerating}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Adopt All ({actions.length})
          </button>
          <button
            type="button"
            onClick={handleDownloadPlan}
            disabled={!plan}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Plan</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {planError && (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <div>
            <p className="font-semibold">Could not refresh AI plan</p>
            <p className="mt-0.5 text-red-800">{planError}</p>
          </div>
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-900 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Generation</span>
          </button>
        </div>
      )}

      {/* AI Briefing & Indoor Filtration Visual Split */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div
          aria-live="polite"
          className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between"
        >
          {isGenerating ? (
            <div className="space-y-3 animate-pulse" aria-label="Generating personalized air quality briefing">
              <div className="h-4 w-40 rounded bg-slate-200" />
              <div className="h-5 w-full rounded bg-slate-200" />
              <div className="h-5 w-5/6 rounded bg-slate-200" />
              <div className="pt-3 border-t border-slate-100 h-12 w-full rounded bg-slate-100" />
            </div>
          ) : (
            <>
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Today’s Household Air Briefing
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {plan?.summary}
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-200">
                <span className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                  Ventilation &amp; Window Verdict
                </span>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">
                  {plan?.ventilationVerdict}
                </p>
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col sm:flex-row lg:flex-row">
          <div className="sm:w-44 lg:w-48 shrink-0 bg-slate-100 relative">
            {!filtrationImgFailed ? (
              <img
                src="/src/assets/images/indoor_filtration_guide_1795840121567.jpg"
                alt="Architectural cross-section showing sealed double-pane windows blocking winter smog and a HEPA purifier circulating clean indoor air"
                referrerPolicy="no-referrer"
                onError={() => setFiltrationImgFailed(true)}
                className="h-44 sm:h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[160px] w-full items-center justify-center bg-slate-100 text-teal-700">
                <Home className="h-10 w-10" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="p-5 flex flex-col justify-center">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Clean-Room Filtration Principle
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              During severe winter inversions, outdoor PM2.5 penetrates window gaps within 45 minutes. Combining perimeter weatherstripping with continuous medium-speed HEPA or DIY MERV-13 box-fan filtration cuts indoor particle load far more effectively than decorative plants.
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Filter action recommendations by category"
        >
          {(
            [
              { id: 'all', label: 'All Actions' },
              { id: 'routine', label: 'Low-Emission Routines' },
              { id: 'indoor_hack', label: 'Indoor Air Hacks' },
              { id: 'sustainable_alt', label: 'Sustainable Alternatives' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter recommendations by keyword"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter steps or impact..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
        </div>
      </div>

      {/* Action List */}
      <div className="mt-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
        {isGenerating ? (
          <div className="p-6 space-y-6">
            {[1, 2, 3].map((row) => (
              <div key={row} className="animate-pulse space-y-2.5">
                <div className="h-3 w-48 rounded bg-slate-200" />
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="h-4 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredActions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-800">
              No recommendations match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearchTerm('');
              }}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          filteredActions.map((action: ActionRecommendation) => {
            const isAdopted = adoptedSet.has(action.id);
            const CategoryIcon =
              action.category === 'routine'
                ? Wind
                : action.category === 'indoor_hack'
                  ? Home
                  : Leaf;

            return (
              <article
                key={action.id}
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
                        {CATEGORY_LABELS[action.category]}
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

                    {/* Direct Impact Explanation Grid (No nested bordered cards, clean hairline divider) */}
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
          })
        )}
      </div>
    </section>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Home,
  RefreshCw,
  Search,
} from 'lucide-react';
import { formatActionPlanText } from '../lib/planExport';
import type {
  ActionCategory,
  ActionRecommendation,
  TailoredActionPlan,
} from '../types/airQuality';
import { ActionItemCard } from './ActionItemCard';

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

const FILTER_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Actions' },
  { id: 'routine', label: 'Low-Emission Routines' },
  { id: 'indoor_hack', label: 'Indoor Air Hacks' },
  { id: 'sustainable_alt', label: 'Sustainable Alternatives' },
];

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

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleDownloadPlan = () => {
    if (!plan) return;
    const text = formatActionPlanText(plan, adoptedSet);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airwise-plan-${plan.city.toLowerCase().replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % FILTER_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + FILTER_TABS.length) % FILTER_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = FILTER_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setFilter(FILTER_TABS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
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
            aria-label={`Adopt all ${actions.length} recommended actions into your routine`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Adopt All ({actions.length})
          </button>
          <button
            type="button"
            onClick={handleDownloadPlan}
            disabled={!plan}
            aria-label={plan ? `Export ${plan.city} action plan as text file` : 'Export action plan'}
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
          {FILTER_TABS.map((tab, idx) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="action-plan-list"
                tabIndex={active ? 0 : -1}
                onClick={() => setFilter(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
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
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
        </div>
      </div>

      {/* Action List */}
      <div
        id="action-plan-list"
        role="tabpanel"
        aria-labelledby={`tab-${filter}`}
        className="mt-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200"
      >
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
          filteredActions.map((action: ActionRecommendation) => (
            <ActionItemCard
              key={action.id}
              action={action}
              isAdopted={adoptedSet.has(action.id)}
              onToggleAdopt={onToggleAdopt}
            />
          ))
        )}
      </div>
    </section>
  );
};

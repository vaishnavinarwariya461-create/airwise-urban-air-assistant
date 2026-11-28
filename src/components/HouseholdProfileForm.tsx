import React, { useRef } from 'react';
import type {
  CommuteMode,
  DailyPriority,
  HomeVentilationSetup,
  HouseholdProfile,
  SensitiveMemberGroup,
} from '../types/airQuality';

interface HouseholdProfileFormProps {
  profile: HouseholdProfile;
  onChange: (next: HouseholdProfile) => void;
  onSubmit: () => void;
  isGenerating: boolean;
}

const SENSITIVE_OPTIONS: { id: SensitiveMemberGroup; label: string }[] = [
  { id: 'infants_toddlers', label: 'Infants / Toddlers' },
  { id: 'school_children', label: 'School-Age Kids' },
  { id: 'elderly_respiratory', label: 'Elderly or Asthma' },
  { id: 'expecting_mothers', label: 'Expecting Mother' },
];

const COMMUTE_OPTIONS: { id: CommuteMode; label: string }[] = [
  { id: 'personal_car', label: 'Personal Car' },
  { id: 'two_wheeler', label: 'Two-Wheeler' },
  { id: 'public_transit', label: 'Bus / Metro' },
  { id: 'walk_cycle', label: 'Walk / Cycle' },
  { id: 'work_from_home', label: 'Work from Home' },
];

export const HouseholdProfileForm: React.FC<HouseholdProfileFormProps> = ({
  profile,
  onChange,
  onSubmit,
  isGenerating,
}) => {
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const toggleSensitive = (group: SensitiveMemberGroup) => {
    const exists = profile.sensitiveGroups.includes(group);
    const nextGroups = exists
      ? profile.sensitiveGroups.filter((g) => g !== group)
      : [...profile.sensitiveGroups, group];
    onChange({ ...profile, sensitiveGroups: nextGroups });
  };

  const handleCommuteKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % COMMUTE_OPTIONS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + COMMUTE_OPTIONS.length) % COMMUTE_OPTIONS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = COMMUTE_OPTIONS.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      onChange({ ...profile, commuteMode: COMMUTE_OPTIONS[nextIdx].id });
      radioRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <section
      aria-labelledby="household-profile-heading"
      className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-5 border-b border-slate-200">
          <div>
            <h2
              id="household-profile-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Tailor to Your Household &amp; Daily Routine
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Adjust family vulnerabilities, commute mode, and home ventilation so AI recommendations match how you actually live.
            </p>
          </div>
          <button
            type="button"
            onClick={onSubmit}
            disabled={isGenerating}
            className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {isGenerating ? 'Generating Tailored Plan...' : 'Update Tailored Plan'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {/* Sensitive Household Members */}
          <fieldset>
            <legend className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
              Sensitive Members
            </legend>
            <div className="grid grid-cols-1 gap-2">
              {SENSITIVE_OPTIONS.map((opt) => {
                const checked = profile.sensitiveGroups.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'border-teal-700 bg-teal-50/60 text-slate-900 font-medium'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSensitive(opt.id)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Primary Commute Mode */}
          <div>
            <span
              id="commute-group-label"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2"
            >
              Primary Daily Commute
            </span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="commute-group-label">
              {COMMUTE_OPTIONS.map((opt, idx) => {
                const active = profile.commuteMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    ref={(el) => {
                      radioRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => onChange({ ...profile, commuteMode: opt.id })}
                    onKeyDown={(e) => handleCommuteKeyDown(e, idx)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <label
                htmlFor="household-size-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Household Size
              </label>
              <select
                id="household-size-select"
                value={profile.householdSize}
                onChange={(e) =>
                  onChange({ ...profile, householdSize: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'person' : 'people'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Home Setup & Priority */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="home-setup-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Home &amp; Filtration Setup
              </label>
              <select
                id="home-setup-select"
                value={profile.homeSetup}
                onChange={(e) =>
                  onChange({
                    ...profile,
                    homeSetup: e.target.value as HomeVentilationSetup,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                <option value="apartment_hepa">Apartment with HEPA Purifier</option>
                <option value="natural_ventilation">Natural Window Ventilation Only</option>
                <option value="gas_or_wood_stove">Home with Gas / Solid-Fuel Cooking</option>
                <option value="central_hvac">Central HVAC (MERV-13 Capable)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="daily-priority-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                Top Family Priority
              </label>
              <select
                id="daily-priority-select"
                value={profile.dailyPriority}
                onChange={(e) =>
                  onChange({
                    ...profile,
                    dailyPriority: e.target.value as DailyPriority,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                <option value="school_commute">Safer School Run &amp; Commute</option>
                <option value="indoor_comfort">Clean Indoor Air on a Budget</option>
                <option value="elder_protection">Protecting Asthma &amp; Elders</option>
                <option value="neighborhood_action">Cutting Community Smog Emissions</option>
              </select>
            </div>
          </div>

          {/* Lifestyle Notes */}
          <div>
            <label
              htmlFor="lifestyle-notes-input"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Daily Schedule &amp; Constraints
            </label>
            <textarea
              id="lifestyle-notes-input"
              rows={5}
              maxLength={240}
              value={profile.lifestyleNotes}
              onChange={(e) =>
                onChange({ ...profile, lifestyleNotes: e.target.value })
              }
              placeholder="e.g., 8 AM school drop-off, evening dog walk, older windows..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
            <p className="mt-1 text-xs text-slate-600">
              Used directly to personalize your smog timeline and indoor hacks.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

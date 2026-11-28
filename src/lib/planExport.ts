import type { ActionCategory, TailoredActionPlan } from '../types/airQuality';

export const ACTION_CATEGORY_LABELS: Record<ActionCategory, string> = {
  routine: 'Low-Emission Routine',
  indoor_hack: 'Indoor Air Hack',
  sustainable_alt: 'Sustainable Alternative',
};

/**
 * Formats a tailored winter smog action plan and adoption status into plain text for download.
 */
export function formatActionPlanText(
  plan: TailoredActionPlan,
  adoptedIds: Iterable<string>,
): string {
  const adoptedSet = new Set(adoptedIds);
  const lines = [
    `AirWise Family Winter Smog Plan — ${plan.city}`,
    `Generated: ${plan.generatedAt}`,
    '',
    `Briefing: ${plan.summary}`,
    `Ventilation Window: ${plan.ventilationVerdict}`,
    '',
    'Recommended Actions:',
    ...plan.actions.map((action, idx) => {
      const adoptedMark = adoptedSet.has(action.id) ? '[ADOPTED]' : '[OPTIONAL]';
      return [
        `${idx + 1}. ${adoptedMark} ${action.title} (${ACTION_CATEGORY_LABELS[action.category]} · ${action.timeframe})`,
        ...action.steps.map((step) => `   - ${step}`),
        `   Personal impact: ${action.personalImpactSummary} (-${action.pm25ExposureReductionPct}% PM2.5 exposure)`,
        `   Community impact: ${action.communityImpactSummary} (${action.co2eSavedKgPerDay} kg CO2e/day, ${action.pm25EmissionsAvoidedGramsPerDay} g PM2.5/day avoided)`,
        '',
      ].join('\n');
    }),
  ];

  return lines.join('\n');
}

import type {
  ActionRecommendation,
  AirQualitySnapshot,
  AqiSeverityLevel,
  InversionRiskLevel,
  TailoredActionPlan,
} from '../types/airQuality.ts';
import {
  BASELINE_ACTION_PLAN,
  CITY_PRESETS,
  DEFAULT_HOUSEHOLD_PROFILE,
} from '../data/presets.ts';
import {
  sanitizeShortText,
  validateCityQuery,
  validateHouseholdProfile,
} from './validators.ts';

export {
  BASELINE_ACTION_PLAN,
  CITY_PRESETS,
  DEFAULT_HOUSEHOLD_PROFILE,
  sanitizeShortText,
  validateCityQuery,
  validateHouseholdProfile,
};

export interface AqiSeverityMeta {
  level: AqiSeverityLevel;
  label: string;
  shortCode: string;
  guidance: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  accentHex: string;
}

/**
 * Maps a US AQI value to its clinical severity bracket, non-hue-only status code, and guidance.
 */
export function getAqiSeverity(aqi: number): AqiSeverityMeta {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, aqi) : 0;

  if (safeAqi <= 50) {
    return {
      level: 'good',
      label: 'Good Air Quality',
      shortCode: 'NOMINAL',
      guidance: 'Outdoor ventilation and normal family outdoor routines are safe.',
      textClass: 'text-emerald-800',
      surfaceClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      accentHex: '#15803D',
    };
  }
  if (safeAqi <= 100) {
    return {
      level: 'moderate',
      label: 'Moderate Haze',
      shortCode: 'CAUTION',
      guidance: 'Sensitive children or asthma-prone adults should avoid heavy roadside exertion.',
      textClass: 'text-amber-800',
      surfaceClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      accentHex: '#B45309',
    };
  }
  if (safeAqi <= 150) {
    return {
      level: 'unhealthy_sensitive',
      label: 'Unhealthy for Sensitive Groups',
      shortCode: 'ELEVATED',
      guidance: 'Shift school runs and outdoor play to midday windows; run indoor filtration.',
      textClass: 'text-orange-800',
      surfaceClass: 'bg-orange-50',
      borderClass: 'border-orange-200',
      accentHex: '#C2410C',
    };
  }
  if (safeAqi <= 200) {
    return {
      level: 'unhealthy',
      label: 'Unhealthy Winter Smog',
      shortCode: 'HIGH RISK',
      guidance: 'Keep windows sealed during morning/evening peaks and wear N95 masks outdoors.',
      textClass: 'text-red-800',
      surfaceClass: 'bg-red-50',
      borderClass: 'border-red-200',
      accentHex: '#B91C1C',
    };
  }
  if (safeAqi <= 300) {
    return {
      level: 'very_unhealthy',
      label: 'Severe Smog Episode',
      shortCode: 'SEVERE',
      guidance: 'Avoid outdoor exercise, seal draft gaps, and shift to zero-smoke indoor habits.',
      textClass: 'text-rose-900',
      surfaceClass: 'bg-rose-50',
      borderClass: 'border-rose-300',
      accentHex: '#9F1239',
    };
  }
  return {
    level: 'hazardous',
    label: 'Hazardous Particulate Emergency',
    shortCode: 'EMERGENCY',
    guidance: 'Shelter indoors with active HEPA/DIY filtration and eliminate all combustion.',
    textClass: 'text-purple-900',
    surfaceClass: 'bg-purple-50',
    borderClass: 'border-purple-300',
    accentHex: '#7E22CE',
  };
}

/**
 * Estimates near-surface thermal inversion risk from temperature, wind speed, and PM2.5 concentration.
 */
export function calculateThermalInversionRisk(
  temperatureC: number,
  windSpeedKmh: number,
  pm25: number,
): InversionRiskLevel {
  if (windSpeedKmh <= 6 && temperatureC <= 14 && pm25 >= 110) {
    return 'Severe';
  }
  if ((windSpeedKmh <= 9 && temperatureC <= 16 && pm25 >= 65) || pm25 >= 150) {
    return 'High';
  }
  if (windSpeedKmh <= 13 && pm25 >= 35) {
    return 'Moderate';
  }
  return 'Low';
}

export interface VentilationWindowEstimate {
  bestStartHour: string;
  bestEndHour: string;
  bestAvgPm25: number;
  worstHour: string;
  worstPm25: number;
  shouldKeepSealed: boolean;
}

/**
 * Finds the cleanest 2-hour daytime ventilation window and flags whether windows should stay sealed.
 */
export function estimateVentilationWindow(
  hourly: { hourLabel: string; pm25: number }[],
): VentilationWindowEstimate {
  if (!hourly || hourly.length < 2) {
    return {
      bestStartHour: '13:00',
      bestEndHour: '15:00',
      bestAvgPm25: 0,
      worstHour: '08:00',
      worstPm25: 0,
      shouldKeepSealed: true,
    };
  }

  let bestIndex = 0;
  let bestAvg = Number.POSITIVE_INFINITY;

  for (let i = 0; i < hourly.length - 1; i++) {
    const avg = (hourly[i].pm25 + hourly[i + 1].pm25) / 2;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIndex = i;
    }
  }

  let worstIndex = 0;
  let worstVal = -1;
  for (let i = 0; i < hourly.length; i++) {
    if (hourly[i].pm25 > worstVal) {
      worstVal = hourly[i].pm25;
      worstIndex = i;
    }
  }

  const roundedBest = Math.round(bestAvg * 10) / 10;
  return {
    bestStartHour: hourly[bestIndex].hourLabel,
    bestEndHour: hourly[Math.min(bestIndex + 2, hourly.length - 1)].hourLabel,
    bestAvgPm25: roundedBest,
    worstHour: hourly[worstIndex].hourLabel,
    worstPm25: Math.round(worstVal * 10) / 10,
    shouldKeepSealed: roundedBest > 55,
  };
}

export interface AdoptedImpactSummary {
  adoptedCount: number;
  personalExposureReductionPct: number;
  estimatedIndoorPm25: number;
  pm25DoseAvoidedUgM3: number;
  householdCo2eSavedKgPerDay: number;
  householdPm25AvoidedGramsPerDay: number;
  communityCo2eSavedKgPer90Days: number;
  communityPm25AvoidedKgPer90Days: number;
}

/**
 * Models personal exposure reduction (multiplicative diminishing returns capped at 82%) and 90-day community savings.
 */
export function calculateAdoptedImpact(
  actions: ActionRecommendation[],
  adoptedIds: string[],
  outdoorPm25: number,
  householdSize: number,
  communityHouseholds: number,
): AdoptedImpactSummary {
  const adoptedSet = new Set(adoptedIds);
  const selected = actions.filter((a) => adoptedSet.has(a.id));

  let remainingFraction = 1;
  let co2eDay = 0;
  let pm25GramsDay = 0;

  for (const item of selected) {
    const pct = Math.min(45, Math.max(0, item.pm25ExposureReductionPct)) / 100;
    remainingFraction *= 1 - pct;
    co2eDay += Math.max(0, item.co2eSavedKgPerDay);
    pm25GramsDay += Math.max(0, item.pm25EmissionsAvoidedGramsPerDay);
  }

  const rawReductionPct = (1 - remainingFraction) * 100;
  const personalExposureReductionPct = Math.min(82, Math.round(rawReductionPct));
  const safeOutdoorPm25 = Math.max(5, outdoorPm25);
  // Typical unmitigated indoor infiltration during winter smog is ~0.68 of outdoor PM2.5
  const baselineIndoorPm25 = safeOutdoorPm25 * 0.68;
  const estimatedIndoorPm25 =
    Math.round(baselineIndoorPm25 * (1 - personalExposureReductionPct / 100) * 10) / 10;
  const pm25DoseAvoidedUgM3 =
    Math.round((baselineIndoorPm25 - estimatedIndoorPm25) * 10) / 10;

  const sizeFactor = Math.max(1, Math.min(12, householdSize)) / 3;
  const adjustedCo2eDay = Math.round(co2eDay * (0.7 + 0.3 * sizeFactor) * 100) / 100;
  const adjustedPm25GramsDay = Math.round(pm25GramsDay * (0.75 + 0.25 * sizeFactor) * 10) / 10;

  const safeCommunity = Math.max(1, Math.min(5000, communityHouseholds));
  const communityCo2eSavedKgPer90Days = Math.round(adjustedCo2eDay * safeCommunity * 90);
  const communityPm25AvoidedKgPer90Days =
    Math.round(((adjustedPm25GramsDay * safeCommunity * 90) / 1000) * 10) / 10;

  return {
    adoptedCount: selected.length,
    personalExposureReductionPct,
    estimatedIndoorPm25,
    pm25DoseAvoidedUgM3,
    householdCo2eSavedKgPerDay: adjustedCo2eDay,
    householdPm25AvoidedGramsPerDay: adjustedPm25GramsDay,
    communityCo2eSavedKgPer90Days,
    communityPm25AvoidedKgPer90Days,
  };
}

/**
 * Generates an instant deterministic baseline smog protocol for a city snapshot prior to Gemini customization.
 */
export function buildBaselinePlan(air: AirQualitySnapshot): TailoredActionPlan {
  const win = estimateVentilationWindow(air.hourly);
  return {
    city: air.city,
    generatedAt: 'Baseline Protocol',
    summary: `${air.city} is currently recording US AQI ${air.usAqi} (PM2.5 ${air.pm25.toFixed(1)} µg/m³) with ${air.inversionRisk.toLowerCase()} thermal inversion trapping near street level. Prioritize indoor HEPA sealing during morning and late-evening peaks while shifting essential trips to midday.`,
    ventilationVerdict: win.shouldKeepSealed
      ? `Keep exterior windows sealed today. Even the lowest-smog window (${win.bestStartHour}–${win.bestEndHour}) averages ${win.bestAvgPm25} µg/m³ PM2.5; rely on active indoor filtration instead.`
      : `Brief 15-minute cross-ventilation is safest between ${win.bestStartHour} and ${win.bestEndHour} (~${win.bestAvgPm25} µg/m³ PM2.5), then seal frames before ${win.worstHour} rush peaks.`,
    actions: BASELINE_ACTION_PLAN,
  };
}

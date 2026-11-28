import type {
  ActionRecommendation,
  AirQualitySnapshot,
  AqiSeverityLevel,
  CommuteMode,
  DailyPriority,
  HomeVentilationSetup,
  HouseholdProfile,
  InversionRiskLevel,
  SensitiveMemberGroup,
} from '../types/airQuality';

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

  // Prefer daytime hours (09:00 to 17:00) when available for realistic ventilation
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

export function calculateAdoptedImpact(
  actions: ActionRecommendation[],
  adoptedIds: string[],
  outdoorPm25: number,
  householdSize: number,
  communityHouseholds: number,
): AdoptedImpactSummary {
  const adoptedSet = new Set(adoptedIds);
  const selected = actions.filter((a) => adoptedSet.has(a.id));

  // Diminishing-returns multiplicative model so combined exposure reduction stays physically plausible (capped at 82%)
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

const VALID_SENSITIVE_GROUPS = new Set<SensitiveMemberGroup>([
  'infants_toddlers',
  'school_children',
  'elderly_respiratory',
  'expecting_mothers',
]);

const VALID_COMMUTE_MODES = new Set<CommuteMode>([
  'personal_car',
  'two_wheeler',
  'public_transit',
  'walk_cycle',
  'work_from_home',
]);

const VALID_HOME_SETUPS = new Set<HomeVentilationSetup>([
  'apartment_hepa',
  'natural_ventilation',
  'gas_or_wood_stove',
  'central_hvac',
]);

const VALID_PRIORITIES = new Set<DailyPriority>([
  'school_commute',
  'indoor_comfort',
  'elder_protection',
  'neighborhood_action',
]);

export function sanitizeShortText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateHouseholdProfile(input: unknown): {
  valid: boolean;
  error?: string;
  profile?: HouseholdProfile;
} {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Household profile must be an object.' };
  }
  const raw = input as Record<string, unknown>;

  const householdSize = Number(raw.householdSize);
  if (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 12) {
    return { valid: false, error: 'Household size must be between 1 and 12.' };
  }

  if (!Array.isArray(raw.sensitiveGroups)) {
    return { valid: false, error: 'Sensitive groups must be a list.' };
  }
  const sensitiveGroups = raw.sensitiveGroups.filter(
    (g): g is SensitiveMemberGroup =>
      typeof g === 'string' && VALID_SENSITIVE_GROUPS.has(g as SensitiveMemberGroup),
  );

  if (typeof raw.commuteMode !== 'string' || !VALID_COMMUTE_MODES.has(raw.commuteMode as CommuteMode)) {
    return { valid: false, error: 'Invalid commute mode selected.' };
  }

  if (typeof raw.homeSetup !== 'string' || !VALID_HOME_SETUPS.has(raw.homeSetup as HomeVentilationSetup)) {
    return { valid: false, error: 'Invalid home ventilation setup selected.' };
  }

  if (
    typeof raw.dailyPriority !== 'string' ||
    !VALID_PRIORITIES.has(raw.dailyPriority as DailyPriority)
  ) {
    return { valid: false, error: 'Invalid daily priority selected.' };
  }

  const lifestyleNotes = sanitizeShortText(raw.lifestyleNotes ?? '', 240);

  return {
    valid: true,
    profile: {
      householdSize,
      sensitiveGroups,
      commuteMode: raw.commuteMode as CommuteMode,
      homeSetup: raw.homeSetup as HomeVentilationSetup,
      dailyPriority: raw.dailyPriority as DailyPriority,
      lifestyleNotes,
    },
  };
}

export function validateCityQuery(city: unknown): { valid: boolean; cleanCity: string; error?: string } {
  const cleanCity = sanitizeShortText(city, 80);
  if (cleanCity.length < 2) {
    return { valid: false, cleanCity: '', error: 'Please enter at least 2 characters for a city name.' };
  }
  if (!/^[\p{L}\p{N}\s,.'-]+$/u.test(cleanCity)) {
    return { valid: false, cleanCity: '', error: 'City name contains unsupported characters.' };
  }
  return { valid: true, cleanCity };
}

function buildDiurnalCurve(basePm25: number, baseAqi: number): { hourLabel: string; pm25: number; aqi: number }[] {
  // Winter urban inversion diurnal shape: high morning rush (07-09), dip midday (13-16), surge night (20-23)
  const multipliers = [
    1.18, 1.15, 1.1, 1.08, 1.12, 1.2, 1.32, 1.38, 1.28, 1.08, 0.88, 0.72,
    0.62, 0.56, 0.58, 0.65, 0.78, 0.96, 1.14, 1.28, 1.36, 1.35, 1.29, 1.22,
  ];
  return multipliers.map((m, idx) => ({
    hourLabel: `${String(idx).padStart(2, '0')}:00`,
    pm25: Math.round(basePm25 * m * 10) / 10,
    aqi: Math.round(baseAqi * m),
  }));
}

export const CITY_PRESETS: AirQualitySnapshot[] = [
  {
    city: 'New Delhi',
    region: 'National Capital Territory',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    observedAt: 'Winter Smog Baseline',
    source: 'scenario-baseline',
    usAqi: 268,
    pm25: 194.2,
    pm10: 288.5,
    no2: 68.4,
    o3: 32.0,
    temperatureC: 11.4,
    windSpeedKmh: 4.2,
    inversionRisk: 'Severe',
    hourly: buildDiurnalCurve(194.2, 268),
  },
  {
    city: 'Lahore',
    region: 'Punjab',
    country: 'Pakistan',
    latitude: 31.5204,
    longitude: 74.3587,
    observedAt: 'Winter Smog Baseline',
    source: 'scenario-baseline',
    usAqi: 242,
    pm25: 171.6,
    pm10: 254.0,
    no2: 61.2,
    o3: 29.5,
    temperatureC: 12.1,
    windSpeedKmh: 3.8,
    inversionRisk: 'Severe',
    hourly: buildDiurnalCurve(171.6, 242),
  },
  {
    city: 'Salt Lake City',
    region: 'Utah',
    country: 'United States',
    latitude: 40.7608,
    longitude: -111.891,
    observedAt: 'Winter Inversion Baseline',
    source: 'scenario-baseline',
    usAqi: 138,
    pm25: 50.8,
    pm10: 76.4,
    no2: 49.1,
    o3: 36.2,
    temperatureC: -2.5,
    windSpeedKmh: 4.9,
    inversionRisk: 'High',
    hourly: buildDiurnalCurve(50.8, 138),
  },
  {
    city: 'Milan',
    region: 'Lombardy',
    country: 'Italy',
    latitude: 45.4642,
    longitude: 9.19,
    observedAt: 'Po Valley Winter Baseline',
    source: 'scenario-baseline',
    usAqi: 152,
    pm25: 57.9,
    pm10: 84.1,
    no2: 56.3,
    o3: 28.4,
    temperatureC: 4.1,
    windSpeedKmh: 5.5,
    inversionRisk: 'High',
    hourly: buildDiurnalCurve(57.9, 152),
  },
  {
    city: 'Beijing',
    region: 'Beijing Municipality',
    country: 'China',
    latitude: 39.9042,
    longitude: 116.4074,
    observedAt: 'Winter Haze Baseline',
    source: 'scenario-baseline',
    usAqi: 174,
    pm25: 98.4,
    pm10: 141.0,
    no2: 54.0,
    o3: 34.8,
    temperatureC: 1.8,
    windSpeedKmh: 6.4,
    inversionRisk: 'High',
    hourly: buildDiurnalCurve(98.4, 174),
  },
  {
    city: 'London',
    region: 'Greater London',
    country: 'United Kingdom',
    latitude: 51.5072,
    longitude: -0.1276,
    observedAt: 'Winter Traffic Baseline',
    source: 'scenario-baseline',
    usAqi: 72,
    pm25: 22.1,
    pm10: 34.5,
    no2: 41.8,
    o3: 38.6,
    temperatureC: 6.2,
    windSpeedKmh: 11.2,
    inversionRisk: 'Moderate',
    hourly: buildDiurnalCurve(22.1, 72),
  },
];

export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  householdSize: 4,
  sensitiveGroups: ['school_children'],
  commuteMode: 'personal_car',
  homeSetup: 'apartment_hepa',
  dailyPriority: 'school_commute',
  lifestyleNotes: 'Morning school drop-off at 08:00 and evening grocery errands.',
};

export const BASELINE_ACTION_PLAN: ActionRecommendation[] = [
  {
    id: 'baseline-1',
    category: 'routine',
    title: 'Shift outdoor errands to the 13:00–15:00 thermal mixing window',
    timeframe: '13:00 – 15:00',
    difficulty: 'Quick Win',
    steps: [
      'Move playground walks and market errands out of the 07:00–09:30 morning inversion peak.',
      'Use the afternoon dip when sunlight breaks surface temperature inversions.',
    ],
    personalImpactSummary: 'Cuts inhaled PM2.5 during outdoor errands by roughly 38–48% compared to 08:00 rush hour.',
    communityImpactSummary: 'Spreads neighborhood vehicle trips out of stagnant cold-start morning hours.',
    pm25ExposureReductionPct: 24,
    co2eSavedKgPerDay: 0.4,
    pm25EmissionsAvoidedGramsPerDay: 0.6,
  },
  {
    id: 'baseline-2',
    category: 'indoor_hack',
    title: 'Seal bedroom window frames and run HEPA filtration on medium-continuous',
    timeframe: 'All Day & Night',
    difficulty: 'Home Setup',
    steps: [
      'Apply foam weatherstripping or rolled damp towels along leaky window sills facing main roads.',
      'Run purifier continuously at medium CADR in sleeping rooms rather than short high-speed bursts.',
    ],
    personalImpactSummary: 'Reduces indoor fine-particulate infiltration by ~35% while sleeping (8+ hours of exposure).',
    communityImpactSummary: 'Lowers peak household HVAC heating loss during cold winter nights.',
    pm25ExposureReductionPct: 34,
    co2eSavedKgPerDay: 0.9,
    pm25EmissionsAvoidedGramsPerDay: 0.4,
  },
  {
    id: 'baseline-3',
    category: 'indoor_hack',
    title: 'Switch from dry sweeping to damp microfiber mopping and lid-on cooking',
    timeframe: 'Morning & Dinner',
    difficulty: 'Daily Habit',
    steps: [
      'Wet-mop hard floors once daily to trap settled soot instead of resuspending PM10 into indoor air.',
      'Turn on range hood exhaust 3 minutes before lighting gas burners and keep lids on simmering pots.',
    ],
    personalImpactSummary: 'Prevents indoor NO2 and ultrafine cooking spikes that can double living-room PM2.5.',
    communityImpactSummary: 'Reduces vented indoor combustion byproducts entering shared apartment shafts.',
    pm25ExposureReductionPct: 21,
    co2eSavedKgPerDay: 0.5,
    pm25EmissionsAvoidedGramsPerDay: 1.1,
  },
  {
    id: 'baseline-4',
    category: 'sustainable_alt',
    title: 'Consolidate school run via 3-family carpool or metro-plus-N95 link',
    timeframe: '07:45 – 08:30',
    difficulty: 'Daily Habit',
    steps: [
      'Pair with two nearby families on the same school route or switch trips under 2 km to transit/walking with a snug N95.',
      'Turn off the engine immediately during school gate waits rather than idling.',
    ],
    personalImpactSummary: 'Keeps cabin/roadside exposure controlled with recirculation mode + N95 filtration.',
    communityImpactSummary: 'Eliminates 2 cold-start tailpipe journeys per day, directly cutting roadside NO2 and brake/tire PM.',
    pm25ExposureReductionPct: 14,
    co2eSavedKgPerDay: 3.6,
    pm25EmissionsAvoidedGramsPerDay: 3.4,
  },
  {
    id: 'baseline-5',
    category: 'sustainable_alt',
    title: 'Replace open yard/balcony waste burning with wet-leaf municipal composting',
    timeframe: 'Weekly Routine',
    difficulty: 'Quick Win',
    steps: [
      'Bag dry winter leaves and garden trimmings for community composting rather than evening burning.',
      'Report local trash fires via municipal civic helplines during high-inversion alerts.',
    ],
    personalImpactSummary: 'Avoids extreme localized smoke plumes rich in carcinogenic PAHs near ground-floor windows.',
    communityImpactSummary: 'Prevents high-concentration biomass PM2.5 bursts across an entire city block.',
    pm25ExposureReductionPct: 12,
    co2eSavedKgPerDay: 2.1,
    pm25EmissionsAvoidedGramsPerDay: 6.2,
  },
];

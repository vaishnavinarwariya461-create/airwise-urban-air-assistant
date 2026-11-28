import type {
  ActionRecommendation,
  AirQualitySnapshot,
  HouseholdProfile,
} from '../types/airQuality.ts';

function buildDiurnalCurve(
  basePm25: number,
  baseAqi: number,
): { hourLabel: string; pm25: number; aqi: number }[] {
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

/**
 * Curated winter-smog city baselines for instant scenario exploration without external network dependency.
 */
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

/**
 * Default household configuration used on first load.
 */
export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  householdSize: 4,
  sensitiveGroups: ['school_children'],
  commuteMode: 'personal_car',
  homeSetup: 'apartment_hepa',
  dailyPriority: 'school_commute',
  lifestyleNotes: 'Morning school drop-off at 08:00 and evening grocery errands.',
};

/**
 * Evidence-based baseline smog protection actions displayed prior to AI plan customization.
 */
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
    personalImpactSummary:
      'Cuts inhaled PM2.5 during outdoor errands by roughly 38–48% compared to 08:00 rush hour.',
    communityImpactSummary:
      'Spreads neighborhood vehicle trips out of stagnant cold-start morning hours.',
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
    personalImpactSummary:
      'Reduces indoor fine-particulate infiltration by ~35% while sleeping (8+ hours of exposure).',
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
    personalImpactSummary:
      'Prevents indoor NO2 and ultrafine cooking spikes that can double living-room PM2.5.',
    communityImpactSummary:
      'Reduces vented indoor combustion byproducts entering shared apartment shafts.',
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
    personalImpactSummary:
      'Keeps cabin/roadside exposure controlled with recirculation mode + N95 filtration.',
    communityImpactSummary:
      'Eliminates 2 cold-start tailpipe journeys per day, directly cutting roadside NO2 and brake/tire PM.',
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
    personalImpactSummary:
      'Avoids extreme localized smoke plumes rich in carcinogenic PAHs near ground-floor windows.',
    communityImpactSummary:
      'Prevents high-concentration biomass PM2.5 bursts across an entire city block.',
    pm25ExposureReductionPct: 12,
    co2eSavedKgPerDay: 2.1,
    pm25EmissionsAvoidedGramsPerDay: 6.2,
  },
];

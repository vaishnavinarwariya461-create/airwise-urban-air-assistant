import type {
  CommuteMode,
  DailyPriority,
  HomeVentilationSetup,
  HouseholdProfile,
  SensitiveMemberGroup,
} from '../types/airQuality.ts';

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

/**
 * Strips control characters, collapses whitespace, and caps length for untrusted text inputs.
 */
export function sanitizeShortText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates and normalizes a household profile payload submitted from UI or API callers.
 */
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

  if (
    typeof raw.commuteMode !== 'string' ||
    !VALID_COMMUTE_MODES.has(raw.commuteMode as CommuteMode)
  ) {
    return { valid: false, error: 'Invalid commute mode selected.' };
  }

  if (
    typeof raw.homeSetup !== 'string' ||
    !VALID_HOME_SETUPS.has(raw.homeSetup as HomeVentilationSetup)
  ) {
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

/**
 * Validates and normalizes a city lookup query string against safe Unicode character bounds.
 */
export function validateCityQuery(city: unknown): {
  valid: boolean;
  cleanCity: string;
  error?: string;
} {
  const cleanCity = sanitizeShortText(city, 80);
  if (cleanCity.length < 2) {
    return {
      valid: false,
      cleanCity: '',
      error: 'Please enter at least 2 characters for a city name.',
    };
  }
  if (!/^[\p{L}\p{N}\s,.'-]+$/u.test(cleanCity)) {
    return { valid: false, cleanCity: '', error: 'City name contains unsupported characters.' };
  }
  return { valid: true, cleanCity };
}

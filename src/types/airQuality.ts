export type AqiSeverityLevel =
  | 'good'
  | 'moderate'
  | 'unhealthy_sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

export type InversionRiskLevel = 'Low' | 'Moderate' | 'High' | 'Severe';

export interface HourlyAirPoint {
  hourLabel: string;
  pm25: number;
  aqi: number;
}

export interface AirQualitySnapshot {
  city: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  observedAt: string;
  source: 'live-open-meteo' | 'scenario-baseline';
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  temperatureC: number;
  windSpeedKmh: number;
  inversionRisk: InversionRiskLevel;
  hourly: HourlyAirPoint[];
}

export type SensitiveMemberGroup =
  | 'infants_toddlers'
  | 'school_children'
  | 'elderly_respiratory'
  | 'expecting_mothers';

export type CommuteMode =
  | 'personal_car'
  | 'two_wheeler'
  | 'public_transit'
  | 'walk_cycle'
  | 'work_from_home';

export type HomeVentilationSetup =
  | 'apartment_hepa'
  | 'natural_ventilation'
  | 'gas_or_wood_stove'
  | 'central_hvac';

export type DailyPriority =
  | 'school_commute'
  | 'indoor_comfort'
  | 'elder_protection'
  | 'neighborhood_action';

export interface HouseholdProfile {
  householdSize: number;
  sensitiveGroups: SensitiveMemberGroup[];
  commuteMode: CommuteMode;
  homeSetup: HomeVentilationSetup;
  dailyPriority: DailyPriority;
  lifestyleNotes: string;
}

export type ActionCategory = 'routine' | 'indoor_hack' | 'sustainable_alt';

export type ActionDifficulty = 'Quick Win' | 'Daily Habit' | 'Home Setup';

export interface ActionRecommendation {
  id: string;
  category: ActionCategory;
  title: string;
  timeframe: string;
  difficulty: ActionDifficulty;
  steps: string[];
  personalImpactSummary: string;
  communityImpactSummary: string;
  pm25ExposureReductionPct: number;
  co2eSavedKgPerDay: number;
  pm25EmissionsAvoidedGramsPerDay: number;
}

export interface TailoredActionPlan {
  city: string;
  generatedAt: string;
  summary: string;
  ventilationVerdict: string;
  actions: ActionRecommendation[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  keyTakeaways?: string[];
  timestamp: string;
}

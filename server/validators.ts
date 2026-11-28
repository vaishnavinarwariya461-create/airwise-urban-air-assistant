import {
  calculateThermalInversionRisk,
  sanitizeShortText,
  validateCityQuery,
} from '../src/lib/airQuality.ts';
import type { AirQualitySnapshot, HourlyAirPoint } from '../src/types/airQuality.ts';

/**
 * Validates and normalizes an untrusted air quality payload submitted to API routes.
 */
export function validateAirQualityInput(raw: unknown): AirQualitySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const cityCheck = validateCityQuery(data.city);
  if (!cityCheck.valid) return null;

  const usAqi = Number(data.usAqi);
  const pm25 = Number(data.pm25);
  const pm10 = Number(data.pm10);
  const no2 = Number(data.no2);
  const o3 = Number(data.o3);
  const temperatureC = Number(data.temperatureC);
  const windSpeedKmh = Number(data.windSpeedKmh);

  if (
    !Number.isFinite(usAqi) ||
    !Number.isFinite(pm25) ||
    !Number.isFinite(pm10) ||
    !Number.isFinite(no2) ||
    !Number.isFinite(o3)
  ) {
    return null;
  }

  const safeTemp = Number.isFinite(temperatureC) ? temperatureC : 10;
  const safeWind = Number.isFinite(windSpeedKmh) ? windSpeedKmh : 6;
  const safePm25 = Math.max(0, Math.min(1000, pm25));

  return {
    city: cityCheck.cleanCity,
    region: sanitizeShortText(data.region ?? '', 60),
    country: sanitizeShortText(data.country ?? '', 60),
    latitude: Number(data.latitude) || 0,
    longitude: Number(data.longitude) || 0,
    observedAt: sanitizeShortText(data.observedAt ?? '', 40),
    source: data.source === 'live-open-meteo' ? 'live-open-meteo' : 'scenario-baseline',
    usAqi: Math.max(0, Math.min(999, Math.round(usAqi))),
    pm25: safePm25,
    pm10: Math.max(0, Math.min(1500, pm10)),
    no2: Math.max(0, Math.min(500, no2)),
    o3: Math.max(0, Math.min(500, o3)),
    temperatureC: safeTemp,
    windSpeedKmh: safeWind,
    inversionRisk: calculateThermalInversionRisk(safeTemp, safeWind, safePm25),
    hourly: Array.isArray(data.hourly) ? (data.hourly as HourlyAirPoint[]).slice(0, 24) : [],
  };
}

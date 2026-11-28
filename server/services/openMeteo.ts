import { calculateThermalInversionRisk } from '../../src/lib/airQuality.ts';
import type { AirQualitySnapshot, HourlyAirPoint } from '../../src/types/airQuality.ts';

const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_CACHE_ENTRIES = 200;

const aqiCache = new Map<string, { snapshot: AirQualitySnapshot; expiresAt: number }>();

/**
 * Clears the in-memory Open-Meteo telemetry cache (used in deterministic tests).
 */
export function clearAirQualityCache(): void {
  aqiCache.clear();
}

function writeCacheEntry(key: string, snapshot: AirQualitySnapshot): void {
  const now = Date.now();
  if (aqiCache.size >= MAX_CACHE_ENTRIES) {
    for (const [entryKey, entry] of aqiCache.entries()) {
      if (entry.expiresAt <= now) {
        aqiCache.delete(entryKey);
      }
    }
    if (aqiCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = aqiCache.keys().next().value;
      if (oldestKey !== undefined) {
        aqiCache.delete(oldestKey);
      }
    }
  }
  aqiCache.set(key, { snapshot, expiresAt: now + CACHE_TTL_MS });
}

/**
 * Fetches live geocoding, air quality, and weather telemetry for a city via Open-Meteo.
 * Results are cached in memory for 10 minutes to minimize external API calls.
 */
export async function fetchLiveCityAirQuality(
  cityQuery: string,
  fetchFn: typeof fetch = fetch,
): Promise<AirQualitySnapshot> {
  const cacheKey = cityQuery.toLowerCase();
  const cached = aqiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.snapshot;
  }

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`;
  const geoRes = await fetchFn(geoUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!geoRes.ok) {
    throw new Error(`Geocoding service responded with status ${geoRes.status}`);
  }
  const geoData = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const place = geoData.results?.[0];
  if (!place) {
    const err = new Error(`No matching city found for "${cityQuery}".`);
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const lat = Number(place.latitude);
  const lon = Number(place.longitude);

  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&hourly=pm2_5,us_aqi&forecast_days=1&timezone=auto`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&current=temperature_2m,wind_speed_10m&timezone=auto`;

  const [aqRes, weatherRes] = await Promise.all([
    fetchFn(aqUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
    fetchFn(weatherUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
  ]);

  if (!aqRes.ok) {
    throw new Error(`Air quality feed responded with status ${aqRes.status}`);
  }

  const aqJson = (await aqRes.json()) as {
    current?: {
      time?: string;
      us_aqi?: number;
      pm2_5?: number;
      pm10?: number;
      nitrogen_dioxide?: number;
      ozone?: number;
    };
    hourly?: {
      time?: string[];
      pm2_5?: Array<number | null>;
      us_aqi?: Array<number | null>;
    };
  };

  let temperatureC = 10;
  let windSpeedKmh = 8;
  if (weatherRes.ok) {
    const weatherJson = (await weatherRes.json()) as {
      current?: { temperature_2m?: number; wind_speed_10m?: number };
    };
    if (typeof weatherJson.current?.temperature_2m === 'number') {
      temperatureC = Math.round(weatherJson.current.temperature_2m * 10) / 10;
    }
    if (typeof weatherJson.current?.wind_speed_10m === 'number') {
      windSpeedKmh = Math.round(weatherJson.current.wind_speed_10m * 10) / 10;
    }
  }

  const pm25 = Math.round((aqJson.current?.pm2_5 ?? 15) * 10) / 10;
  const pm10 = Math.round((aqJson.current?.pm10 ?? 25) * 10) / 10;
  const no2 = Math.round((aqJson.current?.nitrogen_dioxide ?? 20) * 10) / 10;
  const o3 = Math.round((aqJson.current?.ozone ?? 35) * 10) / 10;
  const usAqi = Math.round(aqJson.current?.us_aqi ?? 50);

  const times = aqJson.hourly?.time ?? [];
  const hourlyPm = aqJson.hourly?.pm2_5 ?? [];
  const hourlyAqi = aqJson.hourly?.us_aqi ?? [];

  const hourly: HourlyAirPoint[] = times.slice(0, 24).map((iso, idx) => {
    const hourPart = iso.split('T')[1]?.slice(0, 5) || `${String(idx).padStart(2, '0')}:00`;
    return {
      hourLabel: hourPart,
      pm25: Math.round((hourlyPm[idx] ?? pm25) * 10) / 10,
      aqi: Math.round(hourlyAqi[idx] ?? usAqi),
    };
  });

  const snapshot: AirQualitySnapshot = {
    city: place.name,
    region: place.admin1 ?? '',
    country: place.country ?? '',
    latitude: lat,
    longitude: lon,
    observedAt: aqJson.current?.time ? `Live · ${aqJson.current.time.replace('T', ' ')}` : 'Live Open-Meteo',
    source: 'live-open-meteo',
    usAqi,
    pm25,
    pm10,
    no2,
    o3,
    temperatureC,
    windSpeedKmh,
    inversionRisk: calculateThermalInversionRisk(temperatureC, windSpeedKmh, pm25),
    hourly,
  };

  writeCacheEntry(cacheKey, snapshot);
  return snapshot;
}

import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  calculateThermalInversionRisk,
  sanitizeShortText,
  validateCityQuery,
  validateHouseholdProfile,
} from './src/lib/airQuality.ts';
import type {
  ActionRecommendation,
  AirQualitySnapshot,
  ChatMessage,
  HourlyAirPoint,
  TailoredActionPlan,
} from './src/types/airQuality';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Simple TTL cache for live Open-Meteo city lookups to keep responses fast & efficient
const aqiCache = new Map<string, { snapshot: AirQualitySnapshot; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchLiveCityAirQuality(cityQuery: string): Promise<AirQualitySnapshot> {
  const cacheKey = cityQuery.toLowerCase();
  const cached = aqiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.snapshot;
  }

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(5000) });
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
    fetch(aqUrl, { signal: AbortSignal.timeout(5000) }),
    fetch(weatherUrl, { signal: AbortSignal.timeout(5000) }),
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

  aqiCache.set(cacheKey, { snapshot, expiresAt: Date.now() + CACHE_TTL_MS });
  return snapshot;
}

function validateAirQualityInput(raw: unknown): AirQualitySnapshot | null {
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

  return {
    city: cityCheck.cleanCity,
    region: sanitizeShortText(data.region ?? '', 60),
    country: sanitizeShortText(data.country ?? '', 60),
    latitude: Number(data.latitude) || 0,
    longitude: Number(data.longitude) || 0,
    observedAt: sanitizeShortText(data.observedAt ?? '', 40),
    source: data.source === 'live-open-meteo' ? 'live-open-meteo' : 'scenario-baseline',
    usAqi: Math.max(0, Math.min(999, Math.round(usAqi))),
    pm25: Math.max(0, Math.min(1000, pm25)),
    pm10: Math.max(0, Math.min(1500, pm10)),
    no2: Math.max(0, Math.min(500, no2)),
    o3: Math.max(0, Math.min(500, o3)),
    temperatureC: Number.isFinite(temperatureC) ? temperatureC : 10,
    windSpeedKmh: Number.isFinite(windSpeedKmh) ? windSpeedKmh : 6,
    inversionRisk: calculateThermalInversionRisk(
      Number.isFinite(temperatureC) ? temperatureC : 10,
      Number.isFinite(windSpeedKmh) ? windSpeedKmh : 6,
      pm25,
    ),
    hourly: Array.isArray(data.hourly) ? (data.hourly as HourlyAirPoint[]).slice(0, 24) : [],
  };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function callGeminiJsonWithRetry<T>(fn: () => Promise<string | undefined>): Promise<T> {
  const delays = [0, 600, 1500];
  let lastError: unknown;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
    try {
      const raw = extractJsonText((await fn()) ?? '');
      if (!raw) {
        throw new Error('Empty response from Gemini.');
      }
      return JSON.parse(raw) as T;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth/key errors
      if (
        msg.includes('GEMINI_API_KEY') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('403')
      ) {
        throw err;
      }
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[AirWise Gemini Error]', msg);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please check Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: 'Unable to generate air quality guidance right now. Please try again.',
  };
}

async function createServer() {
  const app = express();

  app.use(express.json({ limit: '64kb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/air-quality', async (req, res) => {
    const cityCheck = validateCityQuery(req.query.city);
    if (!cityCheck.valid) {
      res.status(400).json({ error: cityCheck.error });
      return;
    }

    try {
      const snapshot = await fetchLiveCityAirQuality(cityCheck.cleanCity);
      res.json(snapshot);
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 502;
      const message =
        err instanceof Error ? err.message : 'Unable to reach live air quality telemetry.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/assistant/plan', async (req, res) => {
    const airQuality = validateAirQualityInput(req.body?.airQuality);
    if (!airQuality) {
      res.status(400).json({ error: 'Valid air quality context is required.' });
      return;
    }

    const profileCheck = validateHouseholdProfile(req.body?.householdProfile);
    if (!profileCheck.valid || !profileCheck.profile) {
      res.status(400).json({ error: profileCheck.error || 'Invalid household profile.' });
      return;
    }

    const profile = profileCheck.profile;

    try {
      const ai = getGeminiClient();

      const hourlyBrief = airQuality.hourly
        .filter((_, idx) => idx % 3 === 0)
        .map((h) => `${h.hourLabel}: PM2.5 ${h.pm25} ug/m3 (AQI ${h.aqi})`)
        .join(', ');

      const prompt = `Create a practical, scientifically grounded daily winter smog protection & emission-reduction plan for this household.

Location & Current Air Telemetry:
- City: ${airQuality.city}${airQuality.region ? `, ${airQuality.region}` : ''}${airQuality.country ? `, ${airQuality.country}` : ''}
- US AQI: ${airQuality.usAqi}
- PM2.5: ${airQuality.pm25} ug/m3 | PM10: ${airQuality.pm10} ug/m3 | NO2: ${airQuality.no2} ug/m3 | O3: ${airQuality.o3} ug/m3
- Weather & Thermal Inversion Risk: ${airQuality.temperatureC} C, Wind ${airQuality.windSpeedKmh} km/h -> Inversion Risk: ${airQuality.inversionRisk}
- Diurnal Trend: ${hourlyBrief || 'Morning and evening peaks expected'}

Household Profile:
- Household size: ${profile.householdSize} people
- Sensitive groups: ${profile.sensitiveGroups.length > 0 ? profile.sensitiveGroups.join(', ') : 'none specified'}
- Primary commute: ${profile.commuteMode}
- Home setup: ${profile.homeSetup}
- Daily priority: ${profile.dailyPriority}
- Notes: ${profile.lifestyleNotes || 'None'}

Requirements:
1. Return 6 concrete actions (2 category="routine", 2 category="indoor_hack", 2 category="sustainable_alt").
2. Tailor every recommendation specifically to their city's pollutants (e.g. NO2 traffic vs PM2.5 inversion), their home setup, and their commute.
3. For each action, provide plain-language, quantitative explanations of BOTH personal exposure impact and community emission impact.
4. Keep estimates realistic: pm25ExposureReductionPct between 4 and 40, co2eSavedKgPerDay between 0.1 and 6.0, pm25EmissionsAvoidedGramsPerDay between 0.2 and 8.0.`;

      const parsed = await callGeminiJsonWithRetry<{
        summary?: string;
        ventilationVerdict?: string;
        actions?: Array<Partial<ActionRecommendation>>;
      }>(async () => {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are AirWise, an evidence-based urban air quality and environmental health assistant. Avoid generic filler, avoid unproven myths (like claiming houseplants meaningfully filter PM2.5), and provide practical, empathetic guidance for families navigating winter smog.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description: '2-sentence personalized briefing explaining today’s smog risk and top priority.',
                },
                ventilationVerdict: {
                  type: Type.STRING,
                  description: 'Specific advice on when to keep windows sealed vs brief ventilation.',
                },
                actions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      category: {
                        type: Type.STRING,
                        description: 'One of: routine, indoor_hack, sustainable_alt',
                      },
                      title: { type: Type.STRING },
                      timeframe: { type: Type.STRING },
                      difficulty: {
                        type: Type.STRING,
                        description: 'One of: Quick Win, Daily Habit, Home Setup',
                      },
                      steps: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      personalImpactSummary: { type: Type.STRING },
                      communityImpactSummary: { type: Type.STRING },
                      pm25ExposureReductionPct: { type: Type.NUMBER },
                      co2eSavedKgPerDay: { type: Type.NUMBER },
                      pm25EmissionsAvoidedGramsPerDay: { type: Type.NUMBER },
                    },
                    required: [
                      'id',
                      'category',
                      'title',
                      'timeframe',
                      'difficulty',
                      'steps',
                      'personalImpactSummary',
                      'communityImpactSummary',
                      'pm25ExposureReductionPct',
                      'co2eSavedKgPerDay',
                      'pm25EmissionsAvoidedGramsPerDay',
                    ],
                  },
                },
              },
              required: ['summary', 'ventilationVerdict', 'actions'],
            },
          },
        });
        return response.text;
      });

      const validCategories = new Set(['routine', 'indoor_hack', 'sustainable_alt']);
      const validDifficulties = new Set(['Quick Win', 'Daily Habit', 'Home Setup']);

      const sanitizedActions: ActionRecommendation[] = (parsed.actions ?? [])
        .slice(0, 9)
        .map((item, idx) => ({
          id: sanitizeShortText(item.id || `ai-action-${idx + 1}`, 48) || `ai-action-${idx + 1}`,
          category: validCategories.has(String(item.category))
            ? (item.category as ActionRecommendation['category'])
            : idx % 3 === 0
              ? 'routine'
              : idx % 3 === 1
                ? 'indoor_hack'
                : 'sustainable_alt',
          title: sanitizeShortText(item.title || 'Air quality action', 140),
          timeframe: sanitizeShortText(item.timeframe || 'Today', 80),
          difficulty: validDifficulties.has(String(item.difficulty))
            ? (item.difficulty as ActionRecommendation['difficulty'])
            : 'Daily Habit',
          steps: Array.isArray(item.steps)
            ? item.steps.slice(0, 4).map((s) => sanitizeShortText(s, 320)).filter(Boolean)
            : [],
          personalImpactSummary: sanitizeShortText(
            item.personalImpactSummary || 'Reduces household fine-particulate inhalation.',
            320,
          ),
          communityImpactSummary: sanitizeShortText(
            item.communityImpactSummary || 'Lowers local neighborhood winter emissions.',
            320,
          ),
          pm25ExposureReductionPct: Math.max(
            2,
            Math.min(45, Math.round(Number(item.pm25ExposureReductionPct) || 12)),
          ),
          co2eSavedKgPerDay: Math.max(
            0,
            Math.min(12, Math.round((Number(item.co2eSavedKgPerDay) || 0.5) * 10) / 10),
          ),
          pm25EmissionsAvoidedGramsPerDay: Math.max(
            0,
            Math.min(15, Math.round((Number(item.pm25EmissionsAvoidedGramsPerDay) || 0.8) * 10) / 10),
          ),
        }));

      const plan: TailoredActionPlan = {
        city: airQuality.city,
        generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        summary: sanitizeShortText(parsed.summary || '', 650),
        ventilationVerdict: sanitizeShortText(parsed.ventilationVerdict || '', 600),
        actions: sanitizedActions,
      };

      res.json(plan);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const userMessage = sanitizeShortText(req.body?.message, 600);
    if (userMessage.length < 2) {
      res.status(400).json({ error: 'Please enter a question for the air quality advisor.' });
      return;
    }

    const airQuality = validateAirQualityInput(req.body?.airQuality);
    const profileCheck = validateHouseholdProfile(req.body?.householdProfile);
    if (!airQuality || !profileCheck.valid || !profileCheck.profile) {
      res.status(400).json({ error: 'City air quality and household profile context are required.' });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? (req.body.history as ChatMessage[]) : [];
    const safeHistory = rawHistory
      .slice(-6)
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => `${m.role === 'user' ? 'Family' : 'AirWise'}: ${sanitizeShortText(m.content, 400)}`)
      .join('\n');

    const profile = profileCheck.profile;

    try {
      const ai = getGeminiClient();

      const prompt = `Context for this family:
- City: ${airQuality.city} (US AQI ${airQuality.usAqi}, PM2.5 ${airQuality.pm25} ug/m3, PM10 ${airQuality.pm10} ug/m3, NO2 ${airQuality.no2} ug/m3, Temp ${airQuality.temperatureC} C, Wind ${airQuality.windSpeedKmh} km/h, Inversion Risk: ${airQuality.inversionRisk})
- Household: ${profile.householdSize} people, sensitive groups: ${profile.sensitiveGroups.join(', ') || 'none'}, commute: ${profile.commuteMode}, home setup: ${profile.homeSetup}

Recent Conversation:
${safeHistory || 'None'}

Current Family Question:
${userMessage}`;

      const parsed = await callGeminiJsonWithRetry<{
        reply?: string;
        keyTakeaways?: string[];
      }>(async () => {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are AirWise, a practical urban air quality assistant for families facing severe winter smog. Answer concisely in clear plain prose (2-4 sentences) and include 2-3 crisp actionable keyTakeaways explaining the direct personal or community impact. Cite numbers from the active city context when relevant.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Concise, empathetic, science-backed answer tailored to their city and family.',
                },
                keyTakeaways: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 3 short bullet takeaways with direct impact (under 20 words each).',
                },
              },
              required: ['reply', 'keyTakeaways'],
            },
          },
        });
        return response.text;
      });

      res.json({
        reply: sanitizeShortText(parsed.reply || 'Please check your local ventilation window before opening windows.', 900),
        keyTakeaways: Array.isArray(parsed.keyTakeaways)
          ? parsed.keyTakeaways.slice(0, 3).map((t) => sanitizeShortText(t, 280)).filter(Boolean)
          : [],
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AirWise server running at http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

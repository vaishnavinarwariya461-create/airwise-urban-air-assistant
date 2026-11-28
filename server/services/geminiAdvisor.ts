import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { sanitizeShortText } from '../../src/lib/airQuality.ts';
import type {
  ActionRecommendation,
  AirQualitySnapshot,
  ChatMessage,
  HouseholdProfile,
  TailoredActionPlan,
} from '../../src/types/airQuality.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const RETRY_DELAYS_MS = [0, 600, 1500];

const VALID_CATEGORIES = new Set(['routine', 'indoor_hack', 'sustainable_alt']);
const VALID_DIFFICULTIES = new Set(['Quick Win', 'Daily Habit', 'Home Setup']);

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

/**
 * Strips optional Markdown code fences or surrounding prose from LLM JSON responses before parsing.
 */
export function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const unwrapped = fenced ? fenced[1].trim() : trimmed;
  if (unwrapped.startsWith('{') || unwrapped.startsWith('[')) {
    return unwrapped;
  }
  const firstBrace = unwrapped.indexOf('{');
  const lastBrace = unwrapped.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return unwrapped.slice(firstBrace, lastBrace + 1);
  }
  return unwrapped;
}

async function callGeminiJsonWithRetry<T>(fn: () => Promise<string | undefined>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
    if (RETRY_DELAYS_MS[attempt] > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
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

/**
 * Maps upstream Gemini SDK errors to safe HTTP status codes and user-facing messages.
 */
export function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[AirWise Gemini Error]', msg);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured on the server.',
    };
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized.',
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

/**
 * Generates a structured winter smog protection and low-emission plan tailored to city telemetry and household context.
 */
export async function generateTailoredActionPlan(
  airQuality: AirQualitySnapshot,
  profile: HouseholdProfile,
): Promise<TailoredActionPlan> {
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
      model: GEMINI_MODEL,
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

  const sanitizedActions: ActionRecommendation[] = (parsed.actions ?? [])
    .slice(0, 9)
    .map((item, idx) => ({
      id: sanitizeShortText(item.id || `ai-action-${idx + 1}`, 48) || `ai-action-${idx + 1}`,
      category: VALID_CATEGORIES.has(String(item.category))
        ? (item.category as ActionRecommendation['category'])
        : idx % 3 === 0
          ? 'routine'
          : idx % 3 === 1
            ? 'indoor_hack'
            : 'sustainable_alt',
      title: sanitizeShortText(item.title || 'Air quality action', 140),
      timeframe: sanitizeShortText(item.timeframe || 'Today', 80),
      difficulty: VALID_DIFFICULTIES.has(String(item.difficulty))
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

  return {
    city: airQuality.city,
    generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    summary: sanitizeShortText(parsed.summary || '', 650),
    ventilationVerdict: sanitizeShortText(parsed.ventilationVerdict || '', 600),
    actions: sanitizedActions,
  };
}

/**
 * Generates a context-aware urban air quality advisor reply grounded in active city telemetry and household profile.
 */
export async function generateAdvisorReply(
  userMessage: string,
  history: ChatMessage[],
  airQuality: AirQualitySnapshot,
  profile: HouseholdProfile,
): Promise<{ reply: string; keyTakeaways: string[] }> {
  const ai = getGeminiClient();

  const safeHistory = history
    .slice(-6)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => `${m.role === 'user' ? 'Family' : 'AirWise'}: ${sanitizeShortText(m.content, 400)}`)
    .join('\n');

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
      model: GEMINI_MODEL,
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

  return {
    reply: sanitizeShortText(
      parsed.reply || 'Please check your local ventilation window before opening windows.',
      900,
    ),
    keyTakeaways: Array.isArray(parsed.keyTakeaways)
      ? parsed.keyTakeaways.slice(0, 3).map((t) => sanitizeShortText(t, 280)).filter(Boolean)
      : [],
  };
}

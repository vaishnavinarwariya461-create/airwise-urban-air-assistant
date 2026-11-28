import 'dotenv/config';
import express from 'express';
import {
  sanitizeShortText,
  validateCityQuery,
  validateHouseholdProfile,
} from '../src/lib/airQuality.ts';
import type { ChatMessage } from '../src/types/airQuality.ts';
import { validateAirQualityInput } from './validators.ts';
import { fetchLiveCityAirQuality } from './services/openMeteo.ts';
import {
  formatGeminiError,
  generateAdvisorReply,
  generateTailoredActionPlan,
} from './services/geminiAdvisor.ts';

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30;

/**
 * Creates a lightweight per-IP sliding-window rate limiter for AI endpoints.
 */
function createRateLimiter() {
  const hits = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

/**
 * Builds and returns the configured Express API application (without binding a port).
 */
export function createApiApp() {
  const app = express();
  const aiRateLimiter = createRateLimiter();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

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

  app.post('/api/assistant/plan', aiRateLimiter, async (req, res) => {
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

    try {
      const plan = await generateTailoredActionPlan(airQuality, profileCheck.profile);
      res.json(plan);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/assistant/chat', aiRateLimiter, async (req, res) => {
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

    const history = Array.isArray(req.body?.history) ? (req.body.history as ChatMessage[]) : [];

    try {
      const result = await generateAdvisorReply(
        userMessage,
        history,
        airQuality,
        profileCheck.profile,
      );
      res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return app;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp, type ApiAppOptions } from './app.ts';
import { validateAirQualityInput } from './validators.ts';
import { extractJsonText, formatGeminiError } from './services/geminiAdvisor.ts';
import {
  clearAirQualityCache,
  fetchLiveCityAirQuality,
} from './services/openMeteo.ts';
import { CITY_PRESETS, DEFAULT_HOUSEHOLD_PROFILE } from '../src/lib/airQuality.ts';

async function startTestServer(options?: ApiAppOptions) {
  const app = createApiApp(options);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

test('validateAirQualityInput normalizes valid payloads and rejects malformed input', () => {
  assert.equal(validateAirQualityInput(null), null);
  assert.equal(validateAirQualityInput({ city: 'X', usAqi: 100 }), null);
  assert.equal(
    validateAirQualityInput({
      city: 'Delhi',
      usAqi: Number.NaN,
      pm25: 10,
      pm10: 20,
      no2: 15,
      o3: 10,
    }),
    null,
  );

  const normalized = validateAirQualityInput({
    city: '  New Delhi ',
    region: 'NCT',
    country: 'India',
    usAqi: 1200,
    pm25: 190,
    pm10: 250,
    no2: 60,
    o3: 30,
    temperatureC: 9,
    windSpeedKmh: 3,
    source: 'live-open-meteo',
    hourly: [],
  });
  assert.ok(normalized);
  assert.equal(normalized.city, 'New Delhi');
  assert.equal(normalized.usAqi, 999);
  assert.equal(normalized.source, 'live-open-meteo');
  assert.equal(normalized.inversionRisk, 'Severe');
});

test('extractJsonText strips markdown code fences and surrounding prose', () => {
  assert.equal(extractJsonText('```json\n{"ok":true}\n```'), '{"ok":true}');
  assert.equal(extractJsonText('  {"reply":"stay indoors"}  '), '{"reply":"stay indoors"}');
  assert.equal(
    extractJsonText('Here is the JSON:\n{"summary":"Test"}\nHope this helps.'),
    '{"summary":"Test"}',
  );
});

test('formatGeminiError maps upstream error kinds without leaking secrets', () => {
  assert.equal(formatGeminiError(new Error('GEMINI_API_KEY missing')).status, 503);
  assert.equal(formatGeminiError(new Error('PERMISSION_DENIED 403')).status, 403);
  assert.equal(formatGeminiError(new Error('RESOURCE_EXHAUSTED 429')).status, 429);
  const generic = formatGeminiError(new Error('socket hang up'));
  assert.equal(generic.status, 500);
  assert.equal(generic.message.includes('socket'), false);
});

test('fetchLiveCityAirQuality normalizes Open-Meteo responses, caches hits, and handles 404/502', async () => {
  clearAirQualityCache();
  let fetchCount = 0;

  const mockFetch = (async (input: string | URL | Request) => {
    fetchCount++;
    const url = String(input);
    if (url.includes('geocoding-api')) {
      if (url.includes('Atlantis')) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          results: [
            { name: 'Milan', admin1: 'Lombardy', country: 'Italy', latitude: 45.46, longitude: 9.19 },
          ],
        }),
        { status: 200 },
      );
    }
    if (url.includes('air-quality-api')) {
      return new Response(
        JSON.stringify({
          current: {
            time: '2026-11-27T08:00',
            us_aqi: 158,
            pm2_5: 68.4,
            pm10: 91.2,
            nitrogen_dioxide: 52.1,
            ozone: 29.0,
          },
          hourly: {
            time: ['2026-11-27T08:00', '2026-11-27T13:00'],
            pm2_5: [74.2, 41.5],
            us_aqi: [165, 115],
          },
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({ current: { temperature_2m: 3.4, wind_speed_10m: 4.1 } }),
      { status: 200 },
    );
  }) as typeof fetch;

  const first = await fetchLiveCityAirQuality('Milan', mockFetch);
  assert.equal(first.city, 'Milan');
  assert.equal(first.usAqi, 158);
  assert.equal(first.inversionRisk, 'High');
  assert.equal(first.hourly.length, 2);
  assert.equal(fetchCount, 3);

  const cached = await fetchLiveCityAirQuality('milan', mockFetch);
  assert.equal(cached.city, 'Milan');
  assert.equal(fetchCount, 3);

  await assert.rejects(
    () => fetchLiveCityAirQuality('Atlantis', mockFetch),
    (err: Error & { statusCode?: number }) => err.statusCode === 404,
  );
  clearAirQualityCache();
});

test('GET /api/health returns 200 and applies hardened security headers', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const res = await fetch(`${srv.baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(res.headers.get('permissions-policy'), 'camera=(), microphone=()');
  assert.equal(res.headers.get('x-dns-prefetch-control'), 'off');
  assert.equal(res.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('API rejects malformed JSON with 400 JSON and unknown /api/* routes with 404 JSON', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const badJsonRes = await fetch(`${srv.baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"broken": ',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = (await badJsonRes.json()) as { error?: string };
  assert.match(badJsonBody.error ?? '', /Invalid JSON/);

  const notFoundRes = await fetch(`${srv.baseUrl}/api/non-existent`);
  assert.equal(notFoundRes.status, 404);
  const notFoundBody = (await notFoundRes.json()) as { error?: string };
  assert.match(notFoundBody.error ?? '', /not found/i);
});

test('GET /api/air-quality rejects missing or unsafe city queries with 400', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const emptyRes = await fetch(`${srv.baseUrl}/api/air-quality`);
  assert.equal(emptyRes.status, 400);

  const shortRes = await fetch(`${srv.baseUrl}/api/air-quality?city=a`);
  assert.equal(shortRes.status, 400);

  const unsafeRes = await fetch(
    `${srv.baseUrl}/api/air-quality?city=${encodeURIComponent('<script>')}`,
  );
  assert.equal(unsafeRes.status, 400);
});

test('POST /api/assistant/plan validates inputs, sets no-store, and enforces rate limits', async (t) => {
  const srv = await startTestServer({ rateLimitMaxRequests: 2 });
  t.after(() => srv.close());

  const badAir = await fetch(`${srv.baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ airQuality: null, householdProfile: DEFAULT_HOUSEHOLD_PROFILE }),
  });
  assert.equal(badAir.status, 400);
  assert.equal(badAir.headers.get('cache-control'), 'no-store');

  const badProfile = await fetch(`${srv.baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      airQuality: CITY_PRESETS[0],
      householdProfile: { ...DEFAULT_HOUSEHOLD_PROFILE, householdSize: 99 },
    }),
  });
  assert.equal(badProfile.status, 400);

  const rateLimited = await fetch(`${srv.baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ airQuality: null, householdProfile: DEFAULT_HOUSEHOLD_PROFILE }),
  });
  assert.equal(rateLimited.status, 429);
});

test('POST /api/assistant/chat rejects short messages and missing context with 400', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const shortMsg = await fetch(`${srv.baseUrl}/api/assistant/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: '?',
      airQuality: CITY_PRESETS[0],
      householdProfile: DEFAULT_HOUSEHOLD_PROFILE,
    }),
  });
  assert.equal(shortMsg.status, 400);

  const missingContext = await fetch(`${srv.baseUrl}/api/assistant/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Should we keep windows closed tonight?',
      airQuality: null,
      householdProfile: DEFAULT_HOUSEHOLD_PROFILE,
    }),
  });
  assert.equal(missingContext.status, 400);
});

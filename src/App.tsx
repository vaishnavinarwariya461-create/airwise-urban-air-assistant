import { useCallback, useEffect, useRef, useState } from 'react';
import { TopNav } from './components/TopNav';
import { CityTelemetryPanel } from './components/CityTelemetryPanel';
import { HouseholdProfileForm } from './components/HouseholdProfileForm';
import { ActionPlanSection } from './components/ActionPlanSection';
import { ImpactLabSection } from './components/ImpactLabSection';
import { AdvisorChatSection } from './components/AdvisorChatSection';
import {
  buildBaselinePlan,
  CITY_PRESETS,
  DEFAULT_HOUSEHOLD_PROFILE,
} from './lib/airQuality';
import type {
  AirQualitySnapshot,
  ChatMessage,
  HouseholdProfile,
  TailoredActionPlan,
} from './types/airQuality';

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const raw = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as T & { error?: string };
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    throw new Error(parsed?.error || `${fallbackError} (HTTP ${res.status}).`);
  }
  if (!parsed) {
    throw new Error(`${fallbackError} Unexpected response format from server.`);
  }
  return parsed;
}

/**
 * Root AirWise application coordinating live atmospheric telemetry, tailored Gemini plans,
 * personal/community impact simulation, and context-aware family chat.
 */
export default function App() {
  const [airQuality, setAirQuality] = useState<AirQualitySnapshot>(CITY_PRESETS[0]);
  const [isLoadingCity, setIsLoadingCity] = useState(false);
  const [cityError, setCityError] = useState<string | null>(null);

  const [profile, setProfile] = useState<HouseholdProfile>(DEFAULT_HOUSEHOLD_PROFILE);

  const [plan, setPlan] = useState<TailoredActionPlan>(() =>
    buildBaselinePlan(CITY_PRESETS[0]),
  );
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [adoptedIds, setAdoptedIds] = useState<string[]>(['baseline-1', 'baseline-2']);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  const cityAbortRef = useRef<AbortController | null>(null);
  const planAbortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  useEffect(() => {
    return () => {
      cityAbortRef.current?.abort();
      planAbortRef.current?.abort();
    };
  }, []);

  const handleSearchCity = useCallback(async (cityName: string) => {
    cityAbortRef.current?.abort();
    const controller = new AbortController();
    cityAbortRef.current = controller;

    setIsLoadingCity(true);
    setCityError(null);
    try {
      const res = await fetch(`/api/air-quality?city=${encodeURIComponent(cityName)}`, {
        signal: controller.signal,
      });
      const nextAir = await parseJsonResponse<AirQualitySnapshot>(
        res,
        'Could not fetch air quality for that city.',
      );
      setAirQuality(nextAir);
      setPlan(buildBaselinePlan(nextAir));
      setIsAiGenerated(false);
      setAdoptedIds(['baseline-1', 'baseline-2']);
      setPlanError(null);
      setStatusAnnouncement(
        `Loaded live air quality for ${nextAir.city}: US AQI ${nextAir.usAqi}, PM2.5 ${nextAir.pm25.toFixed(1)} micrograms per cubic meter.`,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setCityError(
        err instanceof Error ? err.message : 'Unable to look up city air quality right now.',
      );
    } finally {
      if (cityAbortRef.current === controller) {
        setIsLoadingCity(false);
      }
    }
  }, []);

  const handleSelectPreset = useCallback((preset: AirQualitySnapshot) => {
    cityAbortRef.current?.abort();
    setIsLoadingCity(false);
    setCityError(null);
    setAirQuality(preset);
    setPlan(buildBaselinePlan(preset));
    setIsAiGenerated(false);
    setAdoptedIds(['baseline-1', 'baseline-2']);
    setPlanError(null);
    setStatusAnnouncement(
      `Selected ${preset.city} baseline scenario: US AQI ${preset.usAqi}.`,
    );
  }, []);

  const handleGeneratePlan = useCallback(async () => {
    planAbortRef.current?.abort();
    const controller = new AbortController();
    planAbortRef.current = controller;

    setIsGeneratingPlan(true);
    setPlanError(null);

    const actionPlanEl = document.getElementById('action-plan');
    if (actionPlanEl) {
      actionPlanEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    try {
      const res = await fetch('/api/assistant/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          airQuality,
          householdProfile: profile,
        }),
      });
      const nextPlan = await parseJsonResponse<TailoredActionPlan>(
        res,
        'Failed to generate tailored family plan.',
      );
      setPlan(nextPlan);
      setIsAiGenerated(true);
      setAdoptedIds(nextPlan.actions.slice(0, 2).map((a) => a.id));
      setStatusAnnouncement(
        `Updated tailored winter smog action plan for ${nextPlan.city} with ${nextPlan.actions.length} recommendations.`,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setPlanError(
        err instanceof Error ? err.message : 'Unable to generate plan right now.',
      );
    } finally {
      if (planAbortRef.current === controller) {
        setIsGeneratingPlan(false);
      }
    }
  }, [airQuality, profile]);

  const handleToggleAdopt = useCallback((id: string) => {
    setAdoptedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleAdoptAll = useCallback((ids: string[]) => {
    setAdoptedIds(ids);
  }, []);

  const handleSendMessage = useCallback(
    async (text: string) => {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const priorHistory = messagesRef.current.slice(-6);
      setMessages((prev) => [...prev, userMsg]);
      setIsSendingChat(true);
      setChatError(null);

      try {
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: priorHistory,
            airQuality,
            householdProfile: profile,
          }),
        });
        const data = await parseJsonResponse<{ reply: string; keyTakeaways?: string[] }>(
          res,
          'Unable to get advisor response.',
        );
        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          keyTakeaways: Array.isArray(data.keyTakeaways) ? data.keyTakeaways : [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : 'Advisor request failed. Please try again.',
        );
      } finally {
        setIsSendingChat(false);
      }
    },
    [airQuality, profile],
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      <div aria-live="polite" className="sr-only">
        {statusAnnouncement}
      </div>

      <TopNav onGeneratePlan={handleGeneratePlan} isGenerating={isGeneratingPlan} />

      <main id="main-content" className="flex-1">
        <CityTelemetryPanel
          airQuality={airQuality}
          isLoadingCity={isLoadingCity}
          cityError={cityError}
          onSearchCity={handleSearchCity}
          onSelectPreset={handleSelectPreset}
        />

        <HouseholdProfileForm
          profile={profile}
          onChange={setProfile}
          onSubmit={handleGeneratePlan}
          isGenerating={isGeneratingPlan}
        />

        <ActionPlanSection
          plan={plan}
          adoptedIds={adoptedIds}
          isGenerating={isGeneratingPlan}
          planError={planError}
          isAiGenerated={isAiGenerated}
          onToggleAdopt={handleToggleAdopt}
          onAdoptAll={handleAdoptAll}
          onRegenerate={handleGeneratePlan}
        />

        <ImpactLabSection
          actions={plan.actions}
          adoptedIds={adoptedIds}
          outdoorPm25={airQuality.pm25}
          householdSize={profile.householdSize}
          cityName={airQuality.city}
        />

        <AdvisorChatSection
          cityName={airQuality.city}
          messages={messages}
          isSending={isSendingChat}
          chatError={chatError}
          onSendMessage={handleSendMessage}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            AirWise Urban Air Quality Assistant · Live telemetry via Open-Meteo · Guidance powered by Gemini
          </p>
          <p>
            Educational guidance only — consult a physician for acute respiratory symptoms.
          </p>
        </div>
      </footer>
    </div>
  );
}

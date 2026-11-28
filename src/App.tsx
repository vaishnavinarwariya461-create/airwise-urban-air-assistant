import { useCallback, useState } from 'react';
import { TopNav } from './components/TopNav';
import { CityTelemetryPanel } from './components/CityTelemetryPanel';
import { HouseholdProfileForm } from './components/HouseholdProfileForm';
import { ActionPlanSection } from './components/ActionPlanSection';
import { ImpactLabSection } from './components/ImpactLabSection';
import { AdvisorChatSection } from './components/AdvisorChatSection';
import {
  BASELINE_ACTION_PLAN,
  CITY_PRESETS,
  DEFAULT_HOUSEHOLD_PROFILE,
  estimateVentilationWindow,
} from './lib/airQuality';
import type {
  AirQualitySnapshot,
  ChatMessage,
  HouseholdProfile,
  TailoredActionPlan,
} from './types/airQuality';

function buildBaselinePlan(air: AirQualitySnapshot): TailoredActionPlan {
  const win = estimateVentilationWindow(air.hourly);
  return {
    city: air.city,
    generatedAt: 'Baseline Protocol',
    summary: `${air.city} is currently recording US AQI ${air.usAqi} (PM2.5 ${air.pm25.toFixed(1)} µg/m³) with ${air.inversionRisk.toLowerCase()} thermal inversion trapping near street level. Prioritize indoor HEPA sealing during morning and late-evening peaks while shifting essential trips to midday.`,
    ventilationVerdict: win.shouldKeepSealed
      ? `Keep exterior windows sealed today. Even the lowest-smog window (${win.bestStartHour}–${win.bestEndHour}) averages ${win.bestAvgPm25} µg/m³ PM2.5; rely on active indoor filtration instead.`
      : `Brief 15-minute cross-ventilation is safest between ${win.bestStartHour} and ${win.bestEndHour} (~${win.bestAvgPm25} µg/m³ PM2.5), then seal frames before ${win.worstHour} rush peaks.`,
    actions: BASELINE_ACTION_PLAN,
  };
}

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

  const handleSearchCity = useCallback(async (cityName: string) => {
    setIsLoadingCity(true);
    setCityError(null);
    try {
      const res = await fetch(`/api/air-quality?city=${encodeURIComponent(cityName)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not fetch air quality for that city.');
      }
      const nextAir = data as AirQualitySnapshot;
      setAirQuality(nextAir);
      setPlan(buildBaselinePlan(nextAir));
      setIsAiGenerated(false);
      setAdoptedIds(['baseline-1', 'baseline-2']);
      setPlanError(null);
    } catch (err) {
      setCityError(
        err instanceof Error ? err.message : 'Unable to look up city air quality right now.',
      );
    } finally {
      setIsLoadingCity(false);
    }
  }, []);

  const handleSelectPreset = useCallback((preset: AirQualitySnapshot) => {
    setCityError(null);
    setAirQuality(preset);
    setPlan(buildBaselinePlan(preset));
    setIsAiGenerated(false);
    setAdoptedIds(['baseline-1', 'baseline-2']);
    setPlanError(null);
  }, []);

  const handleGeneratePlan = useCallback(async () => {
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
        body: JSON.stringify({
          airQuality,
          householdProfile: profile,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to generate tailored family plan.');
      }
      const nextPlan = data as TailoredActionPlan;
      setPlan(nextPlan);
      setIsAiGenerated(true);
      setAdoptedIds(nextPlan.actions.slice(0, 2).map((a) => a.id));
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : 'Unable to generate plan right now.',
      );
    } finally {
      setIsGeneratingPlan(false);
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

      setMessages((prev) => [...prev, userMsg]);
      setIsSendingChat(true);
      setChatError(null);

      try {
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: messages.slice(-6),
            airQuality,
            householdProfile: profile,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Unable to get advisor response.');
        }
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
    [airQuality, messages, profile],
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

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
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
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

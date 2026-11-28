import React, { useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage } from '../types/airQuality';

interface AdvisorChatSectionProps {
  cityName: string;
  messages: ChatMessage[];
  isSending: boolean;
  chatError: string | null;
  onSendMessage: (message: string) => void;
}

const QUICK_PROMPTS = [
  'Is it safe to open windows for 15 minutes today?',
  'How do we build an affordable MERV-13 box-fan purifier?',
  'What N95 mask fit works best for school-age children?',
  'How can our apartment society cut evening winter smog?',
];

export const AdvisorChatSection: React.FC<AdvisorChatSectionProps> = ({
  cityName,
  messages,
  isSending,
  chatError,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length < 2 || isSending) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  return (
    <section
      id="advisor"
      aria-labelledby="advisor-heading"
      className="scroll-mt-20 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Guidance & Quick-Ask Prompts */}
        <div className="lg:col-span-4 space-y-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-teal-800">
              Context-Aware GenAI Advisor
            </p>
            <h2
              id="advisor-heading"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900"
            >
              Ask About Today’s Air in {cityName}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Every answer reads your active city’s PM2.5, NO₂, and thermal inversion state alongside your household members and commute setup.
            </p>
          </div>

          <div className="pt-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Common family questions
            </span>
            <div className="flex flex-col gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(q)}
                  className="text-left rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Conversation Thread */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div
            role="log"
            aria-live="polite"
            aria-label={`Conversation with AirWise advisor about ${cityName}`}
            className="h-96 overflow-y-auto p-5 space-y-4 bg-slate-50/40"
          >
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <p className="font-display text-sm font-semibold text-slate-800">
                  No questions asked yet for {cityName}
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  Pick a quick question on the left or ask about school sports, indoor cooking ventilation, purifier sizing, or neighborhood carpooling.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <p>{msg.content}</p>
                    {msg.keyTakeaways && msg.keyTakeaways.length > 0 && (
                      <ul className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-700 list-disc pl-4">
                        {msg.keyTakeaways.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <span className="mt-1 text-[11px] font-mono text-slate-600">
                    {msg.role === 'user' ? 'You' : 'AirWise'} · {msg.timestamp}
                  </span>
                </div>
              ))
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                  Analyzing {cityName} conditions for your household...
                </div>
              </div>
            )}
          </div>

          {chatError && (
            <div role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-3 sm:p-4 flex gap-2"
          >
            <label htmlFor="advisor-input" className="sr-only">
              Ask the urban air quality advisor a question
            </label>
            <input
              id="advisor-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder={`Ask about ${cityName} smog, masks, purifiers, or commutes...`}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
            <button
              type="submit"
              disabled={isSending || draft.trim().length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Ask Advisor</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};

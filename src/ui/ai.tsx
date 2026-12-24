'use client';
/**
 * How the person wants to use AI, chosen once in Settings and remembered on this computer:
 *   off    no AI: AI buttons are replaced by a short note. Everything else works.
 *   chat   copy the instructions into any chat (ChatGPT, Claude, Gemini...) and paste the answer back.
 *   auto   run an AI program installed on this computer, with its own session. Falls back to chat if none.
 *   agent  an agent working in the data folder does the task (advanced).
 */
import { Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AiMode } from '../core/guide.ts';
import type { T } from './api.ts';

export type { AiMode };
const KEY = 'cvmaker.aiMode';
/** Fired whenever the person chooses a mode, even the one already in effect. */
export const AI_MODE_EVENT = 'cvmaker-ai-mode';
const EVENT = AI_MODE_EVENT;

function readMode(): AiMode {
  if (typeof localStorage === 'undefined') return 'auto';
  const v = localStorage.getItem(KEY);
  if (v === 'off' || v === 'chat' || v === 'auto' || v === 'agent') return v;
  // Older versions stored "direct" | "chat" | "agent" under another key.
  const legacy = localStorage.getItem('cvmaker.ai');
  return legacy === 'chat' || legacy === 'agent' ? legacy : 'auto';
}

/** The AI mode, shared by every component on the page and kept in sync when Settings changes it. */
export function useAiMode(): [AiMode, (mode: AiMode) => void] {
  const [mode, setMode] = useState<AiMode>('auto');
  useEffect(() => {
    const sync = () => setMode(readMode());
    sync();
    addEventListener(EVENT, sync);
    addEventListener('storage', sync);
    return () => {
      removeEventListener(EVENT, sync);
      removeEventListener('storage', sync);
    };
  }, []);
  const change = useCallback((next: AiMode) => {
    localStorage.setItem(KEY, next);
    dispatchEvent(new Event(EVENT));
  }, []);
  return [mode, change];
}

/** Marks what AI does, so people can tell it apart from what works on its own. */
export function AiBadge({ t }: { t: T }) {
  return (
    <span className="ai-badge" title={t('ai.badgeHint')}>
      <Sparkles aria-hidden />
      {t('ai.badge')}
    </span>
  );
}

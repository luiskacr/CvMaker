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
import type { ProviderStatus } from '../core/ai-providers.ts';
import {
  aiRoute,
  EMPTY_PREFS,
  parsePrefs,
  type AiPrefs,
  type AiRouteStep,
  type AiUse,
} from '../core/ai-routing.ts';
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

// Not 'cvmaker.ai': older versions stored the AI mode there.
const PREFS = 'cvmaker.aiPrograms';
const PREFS_EVENT = 'cvmaker-ai-prefs';
/** Preferences saved by older versions: a single program and one model per program. */
function readPrefs(): AiPrefs {
  const legacyModels = Object.fromEntries(
    Object.keys(localStorage)
      .filter((k) => k.startsWith('cvmaker.model.'))
      .map((k) => [k.slice('cvmaker.model.'.length), localStorage.getItem(k) ?? '']),
  );
  return parsePrefs(
    localStorage.getItem(PREFS),
    localStorage.getItem('cvmaker.provider') ?? '',
    legacyModels,
  );
}

/** Which AI programs to use and in what order, shared by every component and remembered on this computer. */
export function useAiPrefs(): [AiPrefs, (next: AiPrefs) => void] {
  const [prefs, setPrefs] = useState<AiPrefs>(EMPTY_PREFS);
  useEffect(() => {
    const sync = () => setPrefs(readPrefs());
    sync();
    addEventListener(PREFS_EVENT, sync);
    addEventListener('storage', sync);
    return () => {
      removeEventListener(PREFS_EVENT, sync);
      removeEventListener('storage', sync);
    };
  }, []);
  const save = useCallback((next: AiPrefs) => {
    localStorage.setItem(PREFS, JSON.stringify(next));
    dispatchEvent(new Event(PREFS_EVENT));
  }, []);
  return [prefs, save];
}

/** The programs to try for a use, in order, among the installed ones. */
export function useAiRoute(use: AiUse, providers: ProviderStatus[] | null): AiRouteStep[] {
  const [prefs] = useAiPrefs();
  const installed = (providers ?? []).filter((p) => p.installed).map((p) => p.id);
  return aiRoute(prefs, use, installed);
}

/** Tells the person which AI did the work when the first one could not: "Claude reached its limit; Codex did it." */
export function fallbackNote(res: Response, providers: ProviderStatus[] | null, t: T): string {
  const used = res.headers.get('x-cvmaker-ai');
  const skipped = res.headers.get('x-cvmaker-ai-skipped');
  if (!used || !skipped) return '';
  const name = (id: string) => providers?.find((p) => p.id === id)?.name ?? id;
  try {
    const list = JSON.parse(decodeURIComponent(skipped)) as { id: string; error: string }[];
    return t('ai.fallbackUsed', { skipped: list.map((s) => name(s.id)).join(', '), used: name(used) });
  } catch {
    return '';
  }
}

/**
 * Several AI programs at once: which one does each task. The person orders the connected programs (the
 * first available one is used, the next ones take over if it fails or reaches its usage limit) and can pick
 * a program per use. Pure: the UI keeps the preferences, the server walks the resulting route.
 */
import type { Task } from './ai-tasks.ts';

/** Groups of tasks a person may want to give to different programs. */
export const AI_USES = ['profile', 'jobs', 'interview', 'career', 'mail', 'chat'] as const;
export type AiUse = (typeof AI_USES)[number];

export const TASK_USE: Record<Task, AiUse> = {
  import: 'profile',
  cv: 'profile',
  linkedin: 'career',
  career: 'career',
  explore: 'career',
  salary: 'career',
  patterns: 'career',
  offers: 'career',
  company: 'jobs',
  job: 'jobs',
  tailor: 'jobs',
  messages: 'jobs',
  draft: 'jobs',
  mail: 'mail',
  email: 'mail',
  process: 'mail',
  interview: 'interview',
  answer: 'interview',
  debrief: 'interview',
  mock: 'interview',
};

export type AiPrefs = {
  /** Connected programs, in order of preference. */
  order: string[];
  /** Programs the person turned off: never used, even if installed. */
  off: string[];
  /** A program for a given use; missing means "the first available". */
  uses: Partial<Record<AiUse, string>>;
  /** Model per program (optional). */
  models: Record<string, string>;
};
export const EMPTY_PREFS: AiPrefs = { order: [], off: [], uses: {}, models: {} };

export type AiRouteStep = { id: string; model: string };

/**
 * The programs to try for a use, in order: the one chosen for that use, then the person's order, then any
 * other installed program that is not turned off. Only installed programs are included.
 */
export function aiRoute(prefs: AiPrefs, use: AiUse, installed: string[]): AiRouteStep[] {
  const usable = (id: string) => installed.includes(id) && !prefs.off.includes(id);
  const ids = [prefs.uses[use], ...prefs.order, ...installed].filter(
    (id, i, all): id is string => !!id && usable(id) && all.indexOf(id) === i,
  );
  return ids.map((id) => ({ id, model: prefs.models[id] ?? '' }));
}

/** Reads preferences saved by any version: the new shape, or the single program of older versions. */
export function parsePrefs(
  saved: string | null,
  legacyProvider = '',
  legacyModels: Record<string, string> = {},
) {
  try {
    const p = JSON.parse(saved ?? 'null');
    if (p && typeof p === 'object')
      return {
        order: Array.isArray(p.order) ? p.order.filter((x: unknown) => typeof x === 'string') : [],
        off: Array.isArray(p.off) ? p.off.filter((x: unknown) => typeof x === 'string') : [],
        uses: p.uses && typeof p.uses === 'object' ? p.uses : {},
        models: p.models && typeof p.models === 'object' ? p.models : {},
      } satisfies AiPrefs;
  } catch {
    // Fall through to the older format.
  }
  return { ...EMPTY_PREFS, order: legacyProvider ? [legacyProvider] : [], models: legacyModels };
}

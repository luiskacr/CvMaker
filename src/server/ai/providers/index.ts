/**
 * Direct connection with AI programs the person already has installed and signed in.
 * The registry maps each provider in the catalog (core/ai-providers.ts) to its strategy.
 */
import { PROVIDERS, type ProviderStatus } from '../../../core/ai-providers.ts';
import type { AiRouteStep } from '../../../core/ai-routing.ts';
import { UserError } from '../../errors.ts';
import { cliProvider } from './cli.ts';
import { httpProvider } from './http.ts';
import { extractAnswer, findBinary, inEmptyFolder, runProcess, tail } from './process.ts';
import type { AiProvider, RunOptions } from './types.ts';

const registry = new Map<string, AiProvider>(
  PROVIDERS.map((p) => [p.id, p.kind === 'cli' ? cliProvider(p.id) : httpProvider(p.id)]),
);

/** Some programs reject the "$schema" key Zod adds; the schema is the same without it. */
const withoutMetaSchema = (schema: object) => {
  const { $schema: _, ...rest } = schema as Record<string, unknown>;
  return rest;
};

let cache: { at: number; list: ProviderStatus[] } | null = null;
const CACHE_MS = 60_000;

/** Which providers are installed. Cached for a minute; `refresh` forces a new check. */
export async function detectProviders(refresh = false): Promise<ProviderStatus[]> {
  if (!refresh && cache && Date.now() - cache.at < CACHE_MS) return cache.list;
  const list = await Promise.all(
    PROVIDERS.map(async (p) => ({ ...p, ...(await registry.get(p.id)!.detect()) })),
  );
  cache = { at: Date.now(), list };
  return list;
}

/** Errors after which the next program of the route is tried (not cancelling, not a bad answer). */
const TRY_NEXT = new Set<string>([
  'errors.notInstalled',
  'errors.signIn',
  'errors.aiLimit',
  'errors.aiNoAccess',
  'errors.couldNotStart',
  'errors.aiTooSlow',
  'errors.programFailed',
  'errors.aiError',
  'errors.chooseAi',
]);

/** Model names go to the AI program as an argument: only the characters real model names use. */
export const cleanModel = (m: unknown) => {
  const model = String(m ?? '').trim();
  return /^[\w.:/@+-]{1,100}$/.test(model) ? model : '';
};

/** The route a request asks for: `route` (several programs in order) or the older single `provider`. */
export function routeFromBody(body: Record<string, unknown>): AiRouteStep[] {
  const raw = Array.isArray(body.route) ? body.route : [{ id: body.provider, model: body.model }];
  return raw
    .map((s) => ({ id: String(s?.id ?? ''), model: cleanModel(s?.model) }))
    .filter((s) => registry.has(s.id))
    .slice(0, PROVIDERS.length);
}

export type RouteResult = { raw: string; used: string; skipped: { id: string; error: string }[] };

/**
 * Runs a prompt with the first program of the route that answers. When one fails or reaches its usage
 * limit, the next one takes over; the errors are kept to tell the person what happened.
 */
export async function runAiRoute(
  route: AiRouteStep[],
  prompt: string,
  schema: object,
  options: RunOptions = {},
): Promise<RouteResult> {
  if (!route.length) throw new UserError('errors.chooseAi');
  const skipped: RouteResult['skipped'] = [];
  for (const [i, step] of route.entries()) {
    try {
      const raw = await runAi(step.id, prompt, schema, { ...options, model: step.model || options.model });
      return { raw, used: step.id, skipped };
    } catch (e) {
      const key = (e as UserError).key;
      if (options.signal?.aborted || !TRY_NEXT.has(key) || i === route.length - 1) {
        if (skipped.length && e instanceof UserError)
          throw new UserError('errors.allAiFailed', {
            detail: [...skipped.map((s) => `${s.id}: ${s.error}`), `${step.id}: ${e.message}`].join(' · '),
          });
        throw e;
      }
      skipped.push({ id: step.id, error: (e as Error).message });
    }
  }
  throw new UserError('errors.chooseAi');
}

/** Runs a prompt with a provider and returns the raw answer. */
export async function runAi(
  providerId: string,
  prompt: string,
  schema: object,
  options: RunOptions = {},
): Promise<string> {
  const provider = registry.get(providerId);
  if (!provider) throw new UserError('errors.chooseAi');
  return provider.run(prompt, withoutMetaSchema(schema), { ...options, model: cleanModel(options.model) });
}

/** Read-only tools of Claude Code's mail connectors (Gmail and Outlook). */
const MAIL_TOOLS = [
  'mcp__claude_ai_Gmail__search_threads',
  'mcp__claude_ai_Gmail__get_thread',
  'mcp__claude_ai_Gmail__get_message',
  'mcp__claude_ai_Microsoft_365__outlook_email_search',
  'mcp__claude_ai_Microsoft_365__read_resource',
];

/**
 * Reads the person's email with Claude Code's connectors. It is the only run with tools,
 * and only with tools that read email.
 */
export async function runMailSearch(
  prompt: string,
  schema: object,
  options: RunOptions = {},
): Promise<string> {
  const bin = await findBinary('claude');
  if (!bin) {
    throw new UserError('errors.mailConnector');
  }
  const args = [
    '-p',
    '--output-format',
    'json',
    '--json-schema',
    JSON.stringify(withoutMetaSchema(schema)),
    '--tools',
    '',
    '--allowedTools',
    MAIL_TOOLS.join(','),
    '--no-session-persistence',
    ...(cleanModel(options.model) ? ['--model', cleanModel(options.model)] : []),
  ];
  const r = await inEmptyFolder((cwd) =>
    runProcess(bin, args, { input: prompt, cwd, signal: options.signal }),
  );
  if (r.code !== 0 && !r.stdout.trim())
    throw new UserError('errors.programFailed', { id: 'claude', detail: tail(r.stderr) });
  return extractAnswer(r.stdout, 'claude');
}

export { extractAnswer };
export type { RunOptions };

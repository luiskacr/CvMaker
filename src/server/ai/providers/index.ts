/**
 * Direct connection with AI programs the person already has installed and signed in.
 * The registry maps each provider in the catalog (core/ai-providers.ts) to its strategy.
 */
import { PROVIDERS, type ProviderStatus } from '../../../core/ai-providers.ts';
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

/** Runs a prompt with a provider and returns the raw answer. */
export async function runAi(
  providerId: string,
  prompt: string,
  schema: object,
  options: RunOptions = {},
): Promise<string> {
  const provider = registry.get(providerId);
  if (!provider) throw new UserError('errors.chooseAi');
  return provider.run(prompt, withoutMetaSchema(schema), options);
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
    ...(options.model ? ['--model', options.model] : []),
  ];
  const r = await inEmptyFolder((cwd) =>
    runProcess(bin, args, { input: prompt, cwd, signal: options.signal }),
  );
  if (r.code !== 0 && !r.stdout.trim())
    throw new UserError('errors.programFailed', { id: 'claude', detail: tail(r.stderr) });
  return extractAnswer(r.stdout);
}

export { extractAnswer };
export type { RunOptions };

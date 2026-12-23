/** Local model servers with an HTTP API (Ollama, LM Studio). Nothing leaves the computer. */
import { UserError } from '../../errors.ts';
import { AI_TIMEOUT_MS } from './process.ts';
import type { AiProvider, RunOptions } from './types.ts';

const OLLAMA_URL = process.env.OLLAMA_HOST ?? 'http://localhost:11434';
const LMSTUDIO_URL = process.env.LMSTUDIO_URL ?? 'http://localhost:1234';

async function postJson(id: string, url: string, body: object, signal?: AbortSignal) {
  const s = AbortSignal.any([AbortSignal.timeout(AI_TIMEOUT_MS), ...(signal ? [signal] : [])]);
  let r: Response;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: s,
    });
  } catch (e) {
    const name = (e as Error).name;
    throw new UserError(
      name === 'AbortError' || name === 'TimeoutError'
        ? 'errors.cancelledOrTimeout'
        : 'errors.providerNotRunning',
      { id },
    );
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new UserError('errors.programFailed', {
      id,
      detail: String(json.error?.message ?? json.error ?? r.status),
    });
  return json;
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    return await (await fetch(url, { signal: AbortSignal.timeout(1500) })).json();
  } catch {
    return null; // Not running.
  }
}

type HttpStrategy = {
  models: () => Promise<string[]>;
  chat: (model: string, prompt: string, schema: object, signal?: AbortSignal) => Promise<string>;
};

const STRATEGIES: Record<string, HttpStrategy> = {
  ollama: {
    async models() {
      const r = await getJson(`${OLLAMA_URL}/api/tags`);
      return ((r?.models as { name: string }[]) ?? []).map((m) => m.name);
    },
    async chat(model, prompt, schema, signal) {
      const r = await postJson(
        'ollama',
        `${OLLAMA_URL}/api/chat`,
        {
          model,
          messages: [{ role: 'user', content: prompt }],
          format: schema,
          stream: false,
          options: { num_ctx: 32768, temperature: 0.2 },
        },
        signal,
      );
      return r.message?.content ?? '';
    },
  },
  lmstudio: {
    async models() {
      const r = await getJson(`${LMSTUDIO_URL}/v1/models`);
      return ((r?.data as { id: string }[]) ?? []).map((m) => m.id).filter((m) => !/embed/i.test(m));
    },
    async chat(model, prompt, schema, signal) {
      const r = await postJson(
        'lmstudio',
        `${LMSTUDIO_URL}/v1/chat/completions`,
        {
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
          response_format: { type: 'json_schema', json_schema: { name: 'answer', schema } },
        },
        signal,
      );
      return r.choices?.[0]?.message?.content ?? '';
    },
  },
};

export function httpProvider(id: string): AiProvider {
  const strategy = STRATEGIES[id];
  if (!strategy) throw new Error(`No HTTP strategy for ${id}`);
  return {
    async detect() {
      const models = await strategy.models();
      return {
        installed: models.length > 0,
        version: '',
        models,
        detail: models.length ? `${models.length} model(s)` : '',
      };
    },
    async run(prompt, schema, options: RunOptions) {
      const model = options.model || (await strategy.models())[0];
      if (!model) throw new UserError('errors.noModels', { id });
      return strategy.chat(model, prompt, schema, options.signal);
    },
  };
}

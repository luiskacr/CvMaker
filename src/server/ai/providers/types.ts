import type { ProviderStatus } from '../../../core/ai-providers.ts';

export type RunOptions = { model?: string; signal?: AbortSignal };

/** One way of running a prompt. Every provider returns the raw answer; the caller validates it. */
export interface AiProvider {
  detect(): Promise<Pick<ProviderStatus, 'installed' | 'version' | 'models' | 'detail'>>;
  run(prompt: string, schema: object, options: RunOptions): Promise<string>;
}

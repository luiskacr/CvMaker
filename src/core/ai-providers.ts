/**
 * AI programs CvMaker can run directly, using the session the person already has.
 * CvMaker never sees or stores credentials. Shared with the UI (Settings lists them).
 */
export type ProviderKind = 'cli' | 'http';
export type ProviderInfo = {
  id: string;
  name: string;
  kind: ProviderKind;
  vendor: string;
  /** Where to install it. */
  install: string;
  /** Command to sign in or get a model. */
  login: string;
  /** Not tested end to end with the real program. */
  beta?: boolean;
};
export type ProviderStatus = ProviderInfo & {
  installed: boolean;
  version: string;
  models: string[];
  detail: string;
};

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    kind: 'cli',
    vendor: 'Anthropic',
    install: 'https://code.claude.com/docs/en/quickstart',
    login: 'claude',
  },
  {
    id: 'codex',
    name: 'Codex',
    kind: 'cli',
    vendor: 'OpenAI',
    install: 'https://developers.openai.com/codex/cli',
    login: 'codex login',
  },
  {
    id: 'agy',
    name: 'Antigravity CLI',
    kind: 'cli',
    vendor: 'Google',
    install: 'https://antigravity.google/docs/cli/getting-started',
    login: 'agy',
    beta: true,
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    kind: 'cli',
    vendor: 'Google',
    install: 'https://geminicli.com',
    login: 'gemini',
    beta: true,
  },
  {
    id: 'grok',
    name: 'Grok Build',
    kind: 'cli',
    vendor: 'xAI',
    install: 'https://docs.grok.com/build/overview',
    login: 'grok',
    beta: true,
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot',
    kind: 'cli',
    vendor: 'GitHub',
    install: 'https://docs.github.com/copilot/how-tos/copilot-cli',
    login: 'copilot login',
    beta: true,
  },
  {
    id: 'ollama',
    name: 'Ollama',
    kind: 'http',
    vendor: 'Local',
    install: 'https://ollama.com/download',
    login: 'ollama pull <model>',
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    kind: 'http',
    vendor: 'Local',
    install: 'https://lmstudio.ai',
    login: 'lms server start',
  },
];

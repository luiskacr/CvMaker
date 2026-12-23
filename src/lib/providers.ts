import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { UserError } from './files.ts';

/**
 * Conexión directa con programas de IA que la persona ya tiene instalados y con sesión iniciada.
 * CvMaker no ve ni guarda credenciales: ejecuta el programa oficial, sin herramientas, en una carpeta vacía.
 */
type Kind = 'cli' | 'http';
export type ProviderInfo = {
  id: string;
  name: string;
  kind: Kind;
  vendor: string;
  install: string;
  login: string;
  beta?: boolean;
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
    id: 'ollama',
    name: 'Ollama',
    kind: 'http',
    vendor: 'Local',
    install: 'https://ollama.com/download',
    login: 'ollama pull <modelo>',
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
export type ProviderStatus = ProviderInfo & {
  installed: boolean;
  version: string;
  models: string[];
  detail: string;
};

const WIN = process.platform === 'win32',
  HOME = os.homedir();
const TIMEOUT = 10 * 60_000;
const OLLAMA = process.env.OLLAMA_HOST ?? 'http://localhost:11434',
  LMSTUDIO = process.env.LMSTUDIO_URL ?? 'http://localhost:1234';

/** Busca el programa en PATH y en carpetas donde suelen instalarse aunque la app no las herede. */
async function findBin(name: string): Promise<string | null> {
  const dirs = new Set((process.env.PATH ?? '').split(path.delimiter).filter(Boolean));
  [
    path.join(HOME, '.local', 'bin'),
    path.join(HOME, '.claude', 'local'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(HOME, '.npm-global', 'bin'),
    path.join(HOME, '.bun', 'bin'),
    path.join(HOME, '.grok', 'bin'),
  ].forEach((d) => dirs.add(d));
  if (WIN)
    [
      path.join(process.env.APPDATA ?? '', 'npm'),
      path.join(process.env.LOCALAPPDATA ?? '', 'Programs'),
    ].forEach((d) => dirs.add(d));
  try {
    for (const v of await readdir(path.join(HOME, '.nvm', 'versions', 'node')))
      dirs.add(path.join(HOME, '.nvm', 'versions', 'node', v, 'bin'));
  } catch {
    /* sin nvm */
  }
  const exts = WIN ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const d of dirs)
    for (const e of exts) {
      const p = path.join(d, name + e);
      try {
        await access(p, WIN ? constants.F_OK : constants.X_OK);
        return p;
      } catch {
        /* sigue */
      }
    }
  return null;
}

type Out = { code: number | null; stdout: string; stderr: string };
/** Ejecuta sin shell (los argumentos no se interpretan) salvo los atajos .cmd de Windows, que no reciben texto de la persona. */
function exec(
  bin: string,
  args: string[],
  opts: { input?: string; cwd: string; signal?: AbortSignal; timeout?: number },
): Promise<Out> {
  return new Promise((resolve, reject) => {
    const shell = WIN && /\.(cmd|bat)$/i.test(bin);
    const env = {
      ...process.env,
      PATH: [path.dirname(bin), process.env.PATH].join(path.delimiter),
      NO_COLOR: '1',
      CI: '1',
    };
    const child = spawn(
      shell ? `"${bin}"` : bin,
      shell ? args.map((a) => `"${a.replace(/"/g, '""')}"`) : args,
      { cwd: opts.cwd, env, shell, windowsHide: true },
    );
    let stdout = '',
      stderr = '',
      done = false;
    const stop = (why: string) => {
      if (done) return;
      done = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000).unref();
      reject(new UserError(why));
    };
    const timer = setTimeout(
      () => stop('La IA tardó demasiado (10 min) / The AI took too long'),
      opts.timeout ?? TIMEOUT,
    );
    opts.signal?.addEventListener('abort', () => stop('Cancelado / Cancelled'), { once: true });
    child.stdout.on('data', (d) => {
      stdout += d;
      if (stdout.length > 20e6) stop('Respuesta demasiado grande / Response too large');
    });
    child.stderr.on('data', (d) => {
      stderr += d;
      if (stderr.length > 1e6) stderr = stderr.slice(-1e5);
    });
    child.on('error', (e) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        reject(new UserError(`No se pudo abrir el programa / Could not start: ${e.message}`));
      }
    });
    child.on('close', (code) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      }
    });
    if (opts.input !== undefined) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

/** Saca la respuesta de los distintos formatos de salida: JSON del programa o texto. */
export function extractAnswer(stdout: string): string {
  const lines = stdout.trim().split('\n').filter(Boolean);
  const tryParse = (t: string) => {
    try {
      return JSON.parse(t);
    } catch {
      return undefined;
    }
  };
  const candidates = [tryParse(stdout.trim()), ...lines.reverse().map(tryParse)].filter(
    (x) => x && typeof x === 'object',
  );
  for (const j of candidates) {
    if (j.is_error === true || j.status === 'ERROR' || (j.error && !j.response && !j.result))
      throw new UserError(String(j.result ?? j.error?.message ?? j.error ?? 'Error de la IA'));
    const v =
      j.structured_output ?? j.response ?? j.result ?? j.text ?? j.output ?? j.message?.content ?? j.content;
    if (v !== undefined && v !== null) return typeof v === 'string' ? v : JSON.stringify(v);
  }
  return stdout;
}

const tail = (t: string) => t.trim().split('\n').slice(-4).join(' ').slice(-400);
async function cli(
  id: string,
  prompt: string,
  schema: object,
  model: string,
  signal?: AbortSignal,
): Promise<string> {
  const bin = await findBin(id);
  if (!bin) throw new UserError(`${id} no está instalado / is not installed`);
  // Carpeta vacía: el programa no tiene archivos del proyecto ni de la persona a mano.
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'cvmaker-ai-'));
  try {
    const m = model ? ['--model', model] : [];
    let r: Out;
    if (id === 'claude') {
      const shell = WIN && /\.(cmd|bat)$/i.test(bin);
      r = await exec(
        bin,
        [
          '-p',
          '--output-format',
          'json',
          ...(shell ? [] : ['--json-schema', JSON.stringify(schema)]),
          '--tools',
          '',
          '--strict-mcp-config',
          '--no-session-persistence',
          '--safe-mode',
          ...m,
        ],
        { input: prompt, cwd, signal },
      );
    } else if (id === 'codex') {
      const out = path.join(cwd, 'answer.txt');
      r = await exec(
        bin,
        [
          'exec',
          '-',
          '--sandbox',
          'read-only',
          '--skip-git-repo-check',
          '--ephemeral',
          '--ignore-user-config',
          '-o',
          out,
          ...(model ? ['-m', model] : []),
        ],
        { input: prompt, cwd, signal },
      );
      const last = await readFile(out, 'utf8').catch(() => '');
      if (r.code === 0 && last.trim()) return last;
    } else if (id === 'gemini') {
      r = await exec(
        bin,
        [
          '-p',
          'Siga las instrucciones recibidas y responda solo con el objeto JSON.',
          '--output-format',
          'json',
          '--approval-mode',
          'plan',
          ...m,
        ],
        { input: prompt, cwd, signal },
      );
    } else if (id === 'agy') {
      const file = path.join(cwd, 'schema.json');
      await writeFile(file, JSON.stringify(schema));
      r = await exec(
        bin,
        [
          '--input-format',
          'stream-json',
          '--output-format',
          'stream-json',
          '--json-schema',
          file,
          '--sandbox',
          ...m,
        ],
        { input: `${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`, cwd, signal },
      );
    } else if (id === 'grok') {
      if (WIN && prompt.length > 30000)
        throw new UserError(
          'En Windows, Grok no recibe textos tan largos / On Windows, Grok cannot take such long input',
        );
      r = await exec(bin, ['-p', prompt, '--output-format', 'json', '--no-auto-update', '--cwd', cwd, ...m], {
        cwd,
        signal,
      });
    } else throw new UserError('Proveedor no válido / Invalid provider');
    if (r.code !== 0 && !r.stdout.trim())
      throw new UserError(
        `${id}: ${tail(r.stderr) || `salió con código ${r.code}`}. ${/login|auth|sign in|credential/i.test(r.stderr) ? '¿Inició sesión en el programa? / Are you signed in?' : ''}`,
      );
    return extractAnswer(r.stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

async function http(
  id: string,
  prompt: string,
  schema: object,
  model: string,
  signal?: AbortSignal,
): Promise<string> {
  const s = AbortSignal.any([AbortSignal.timeout(TIMEOUT), ...(signal ? [signal] : [])]);
  const post = async (url: string, body: object) => {
    let r: Response;
    try {
      r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: s,
      });
    } catch (e) {
      throw new UserError(
        (e as Error).name === 'AbortError' || (e as Error).name === 'TimeoutError'
          ? 'Cancelado o tardó demasiado / Cancelled or timed out'
          : `${id} no responde. ¿Está abierto? / is not running`,
      );
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new UserError(`${id}: ${j.error?.message ?? j.error ?? r.status}`);
    return j;
  };
  const pick = model || (await models(id))[0];
  if (!pick) throw new UserError(`${id}: no hay modelos descargados / no models available`);
  if (id === 'ollama')
    return (
      (
        await post(`${OLLAMA}/api/chat`, {
          model: pick,
          messages: [{ role: 'user', content: prompt }],
          format: schema,
          stream: false,
          options: { num_ctx: 32768, temperature: 0.2 },
        })
      ).message?.content ?? ''
    );
  return (
    (
      await post(`${LMSTUDIO}/v1/chat/completions`, {
        model: pick,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        response_format: { type: 'json_schema', json_schema: { name: 'respuesta', schema } },
      })
    ).choices?.[0]?.message?.content ?? ''
  );
}

async function models(id: string): Promise<string[]> {
  try {
    if (id === 'ollama')
      return (
        (await (await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1500) })).json()).models ?? []
      ).map((m: { name: string }) => m.name);
    if (id === 'lmstudio')
      return (
        (await (await fetch(`${LMSTUDIO}/v1/models`, { signal: AbortSignal.timeout(1500) })).json()).data ??
        []
      )
        .map((m: { id: string }) => m.id)
        .filter((m: string) => !/embed/i.test(m));
  } catch {
    /* no está abierto */
  }
  return [];
}

let cache: { at: number; list: ProviderStatus[] } | null = null;
export async function detectAi(refresh = false): Promise<ProviderStatus[]> {
  if (!refresh && cache && Date.now() - cache.at < 60_000) return cache.list;
  const list = await Promise.all(
    PROVIDERS.map(async (p): Promise<ProviderStatus> => {
      if (p.kind === 'http') {
        const ms = await models(p.id);
        return {
          ...p,
          installed: ms.length > 0,
          version: '',
          models: ms,
          detail: ms.length ? `${ms.length} modelo(s)` : '',
        };
      }
      const bin = await findBin(p.id);
      if (!bin) return { ...p, installed: false, version: '', models: [], detail: '' };
      const cwd = os.tmpdir();
      const v = await exec(bin, ['--version'], { cwd, timeout: 8000 }).catch(() => null);
      return {
        ...p,
        installed: true,
        version: (v?.stdout || v?.stderr || '').trim().split('\n')[0].slice(0, 60),
        models: [],
        detail: bin,
      };
    }),
  );
  cache = { at: Date.now(), list };
  return list;
}

/** Herramientas de solo lectura de los conectores de correo de Claude (Gmail y Outlook). */
const MAIL_TOOLS = [
  'mcp__claude_ai_Gmail__search_threads',
  'mcp__claude_ai_Gmail__get_thread',
  'mcp__claude_ai_Gmail__get_message',
  'mcp__claude_ai_Microsoft_365__outlook_email_search',
  'mcp__claude_ai_Microsoft_365__read_resource',
];
/** Leer correos con el conector de Claude Code: única ejecución con herramientas, y solo de lectura de correo. */
export async function runMail(
  prompt: string,
  raw: object,
  o: { model?: string; signal?: AbortSignal } = {},
): Promise<string> {
  const bin = await findBin('claude');
  if (!bin)
    throw new UserError(
      'Requiere Claude Code instalado con el conector de Gmail u Outlook / Requires Claude Code with the Gmail or Outlook connector',
    );
  const { $schema: _, ...schema } = raw as Record<string, unknown>;
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'cvmaker-mail-'));
  try {
    const r = await exec(
      bin,
      [
        '-p',
        '--output-format',
        'json',
        '--json-schema',
        JSON.stringify(schema),
        '--tools',
        '',
        '--allowedTools',
        MAIL_TOOLS.join(','),
        '--no-session-persistence',
        ...(o.model ? ['--model', o.model] : []),
      ],
      { input: prompt, cwd, signal: o.signal },
    );
    if (r.code !== 0 && !r.stdout.trim()) throw new UserError(`claude: ${tail(r.stderr)}`);
    return extractAnswer(r.stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function runAi(
  id: string,
  prompt: string,
  raw: object,
  o: { model?: string; signal?: AbortSignal } = {},
): Promise<string> {
  // Algunos programas no aceptan la referencia "$schema" que agrega la librería; el esquema es el mismo sin ella.
  const { $schema: _, ...schema } = raw as Record<string, unknown>;
  const p = PROVIDERS.find((x) => x.id === id);
  if (!p) throw new UserError('Elija un programa de IA / Choose an AI program');
  return p.kind === 'cli'
    ? cli(id, prompt, schema, o.model ?? '', o.signal)
    : http(id, prompt, schema, o.model ?? '', o.signal);
}

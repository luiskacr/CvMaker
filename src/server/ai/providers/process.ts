/** Finding and running AI command-line programs safely. */
import { execFile, spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PROVIDERS } from '../../../core/ai-providers.ts';
import type { MessageKey } from '../../../core/i18n.ts';
import { UserError } from '../../errors.ts';

export const IS_WINDOWS = process.platform === 'win32';
export const AI_TIMEOUT_MS = 10 * 60_000;
const HOME = os.homedir();
const MAX_STDOUT = 20e6;

/**
 * Looks for a program in PATH and in the folders where these CLIs are usually installed.
 * An app opened from the Dock or Start menu often does not inherit the terminal's PATH.
 */
export async function findBinary(name: string): Promise<string | null> {
  const dirs = new Set((process.env.PATH ?? '').split(path.delimiter).filter(Boolean));
  for (const d of [
    path.join(HOME, '.local', 'bin'),
    path.join(HOME, '.claude', 'local'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(HOME, '.npm-global', 'bin'),
    path.join(HOME, '.bun', 'bin'),
    path.join(HOME, '.grok', 'bin'),
  ]) {
    dirs.add(d);
  }
  if (IS_WINDOWS) for (const d of windowsDirs(name)) dirs.add(d);
  try {
    const nvm = path.join(HOME, '.nvm', 'versions', 'node');
    for (const v of await readdir(nvm)) dirs.add(path.join(nvm, v, 'bin'));
  } catch {
    // No nvm.
  }
  // On Windows, extensionless files next to the .cmd shims are scripts for Unix shells: they cannot run.
  const extensions = IS_WINDOWS ? ['.exe', '.cmd', '.bat'] : [''];
  for (const dir of dirs) {
    for (const ext of extensions) {
      const candidate = path.join(dir, name + ext);
      try {
        await access(candidate, IS_WINDOWS ? constants.F_OK : constants.X_OK);
        return candidate;
      } catch {
        // Keep looking.
      }
    }
  }
  return IS_WINDOWS ? whereOnWindows(name) : null;
}

/** Folders where Windows installers put these programs: npm, pnpm, Volta, Bun, Scoop, winget. */
export function windowsDirs(
  name: string,
  env: Record<string, string | undefined> = process.env,
  home = HOME,
): string[] {
  const appData = env.APPDATA ?? path.join(home, 'AppData', 'Roaming');
  const local = env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local');
  return [
    path.join(appData, 'npm'),
    path.join(local, 'pnpm'),
    path.join(local, 'Volta', 'bin'),
    path.join(home, 'scoop', 'shims'),
    path.join(local, 'Microsoft', 'WinGet', 'Links'),
    path.join(local, 'Programs'),
    path.join(local, 'Programs', name),
    path.join(local, 'Programs', name, 'bin'),
    path.join(local, name, 'bin'),
  ];
}

/** Last resort on Windows: ask the system, which knows the full PATH and App Paths. */
function whereOnWindows(name: string): Promise<string | null> {
  return new Promise((resolve) =>
    execFile('where.exe', [name], { windowsHide: true, timeout: 5000 }, (err, stdout) => {
      if (err) return resolve(null);
      const found = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      // Prefer what can be run directly: an .exe, then a .cmd shim (never the extensionless Unix script).
      resolve(found.find((f) => /\.exe$/i.test(f)) ?? found.find((f) => /\.(cmd|bat)$/i.test(f)) ?? null);
    }),
  );
}

/** Windows .cmd/.bat shims would need cmd.exe, which re-parses arguments (see `windowsLaunch`). */
export const needsShell = (bin: string) => IS_WINDOWS && /\.(cmd|bat)$/i.test(bin);

export type ProcessOutput = { code: number | null; stdout: string; stderr: string };
type Launch = { command: string; args: string[]; env: Record<string, string> };

/**
 * The script an npm or pnpm .cmd shim starts, e.g. `"%dp0%\node_modules\@openai\codex\bin\codex.js" %*`.
 * Null when the shim has another shape.
 */
export function shimScript(text: string, dir: string): string | null {
  const m = /"%(?:~dp0|dp0%)\\?([^"%]+?\.[cm]?js)"/i.exec(text);
  return m ? path.join(dir, m[1]) : null;
}

/**
 * On Windows, cmd.exe re-parses the arguments of a .cmd/.bat file ("BatBadBut"): text from a posting or
 * an email could break out of its quotes and run commands. So CvMaker never runs a shim through the shell
 * with untrusted text: it reads the shim and starts its script with Node directly. The Node it uses is the
 * one next to the shim, the one in PATH, or (desktop app) its own engine.
 */
async function windowsLaunch(bin: string): Promise<Launch | null> {
  const script = shimScript(await readFile(bin, 'utf8').catch(() => ''), path.dirname(bin));
  if (!script) return null;
  const local = path.join(path.dirname(bin), 'node.exe');
  const node =
    (await access(local).then(
      () => local,
      () => null,
    )) ?? (await findBinary('node'));
  if (node) return { command: node, args: [script], env: {} };
  const engine = process.env.CVMAKER_NODE;
  return engine ? { command: engine, args: [script], env: { ELECTRON_RUN_AS_NODE: '1' } } : null;
}

/** What may go through cmd.exe when a shim cannot be read: no quotes, %, !, ^, &, |, <, >, newlines. */
const SHELL_SAFE = /^[A-Za-z0-9 _@+=:,./\\-]*$/;

/**
 * Runs a program without a shell, so arguments are never interpreted. Windows .cmd shims are started
 * through their script (see `windowsLaunch`); one that cannot be read only runs with plain arguments.
 */
export async function runProcess(
  bin: string,
  args: string[],
  options: { input?: string; cwd: string; signal?: AbortSignal; timeout?: number },
): Promise<ProcessOutput> {
  let launch: Launch = { command: bin, args: [], env: {} };
  let shell = false;
  if (needsShell(bin)) {
    const direct = await windowsLaunch(bin);
    if (direct) launch = direct;
    else if (args.every((a) => SHELL_SAFE.test(a))) shell = true;
    else throw new UserError('errors.unsafeShim', { name: path.basename(bin) });
  }
  return new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      ...launch.env,
      PATH: [path.dirname(bin), process.env.PATH].join(path.delimiter),
      NO_COLOR: '1',
      CI: '1',
    };
    const all = [...launch.args, ...args];
    const child = spawn(shell ? `"${bin}"` : launch.command, shell ? all.map((a) => `"${a}"`) : all, {
      cwd: options.cwd,
      env,
      shell,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = () => {
      settled = true;
      clearTimeout(timer);
    };
    const stop = (reason: MessageKey) => {
      if (settled) return;
      finish();
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000).unref();
      reject(new UserError(reason));
    };
    const timer = setTimeout(() => stop('errors.aiTooSlow'), options.timeout ?? AI_TIMEOUT_MS);
    options.signal?.addEventListener('abort', () => stop('errors.cancelled'), { once: true });
    child.stdout.on('data', (d) => {
      stdout += d;
      if (stdout.length > MAX_STDOUT) stop('errors.responseTooLarge');
    });
    child.stderr.on('data', (d) => {
      stderr += d;
      if (stderr.length > 1e6) stderr = stderr.slice(-1e5);
    });
    child.on('error', (e) => {
      if (settled) return;
      finish();
      reject(new UserError('errors.couldNotStart', { detail: e.message }));
    });
    child.on('close', (code) => {
      if (settled) return;
      finish();
      resolve({ code, stdout, stderr });
    });
    child.stdin.end(options.input);
  });
}

/** Runs `fn` inside an empty temporary folder: the AI program has no project or personal files at hand. */
export async function inEmptyFolder<T>(fn: (cwd: string) => Promise<T>): Promise<T> {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'cvmaker-ai-'));
  try {
    return await fn(cwd);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

/** The last lines of stderr, for error messages. */
export const tail = (t: string) => t.trim().split('\n').slice(-4).join(' ').slice(-400);

/**
 * Extracts the answer from the different output formats of these programs: a JSON envelope
 * (one object, or one per line) with the answer in one of several fields, or plain text.
 */
export function extractAnswer(stdout: string, id = 'AI'): string {
  const tryParse = (t: string) => {
    try {
      return JSON.parse(t);
    } catch {
      return undefined;
    }
  };
  const lines = stdout.trim().split('\n').filter(Boolean).reverse();
  const candidates = [tryParse(stdout.trim()), ...lines.map(tryParse)].filter(
    (x) => x && typeof x === 'object',
  );
  for (const j of candidates) {
    if (j.is_error === true || j.status === 'ERROR' || (j.error && !j.response && !j.result)) {
      const detail = String(j.result ?? j.error?.message ?? j.error ?? '');
      // Errors inside the answer get the same reading as errors on stderr: sign in, limits, no access.
      if (!detail) throw new UserError('errors.aiError');
      throw failure(id, { code: 1, stdout: '', stderr: detail });
    }
    const value =
      j.structured_output ?? j.response ?? j.result ?? j.text ?? j.output ?? j.message?.content ?? j.content;
    if (value !== undefined && value !== null)
      return typeof value === 'string' ? value : JSON.stringify(value);
  }
  return stdout;
}

/** Turns a failed run into a readable error, hinting at sign-in problems. */
export function failure(id: string, r: ProcessOutput): UserError {
  // Usage limits first: their messages sometimes mention the account too.
  if (
    /rate.?limit|usage limit|quota|too many requests|\b429\b|limit (reached|exceeded)|out of credits/i.test(
      r.stderr,
    )
  ) {
    const p = PROVIDERS.find((x) => x.id === id);
    return new UserError('errors.aiLimit', { name: p?.name ?? id });
  }
  // Signed in, but the account has no access (no subscription, or an organization policy).
  if (
    /access denied by policy|subscription does not include|not (enabled|entitled)|no active subscription/i.test(
      r.stderr,
    )
  ) {
    const p = PROVIDERS.find((x) => x.id === id);
    return new UserError('errors.aiNoAccess', { name: p?.name ?? id });
  }
  const known = PROVIDERS.find((x) => x.id === id);
  // Sign-in problems name the command to run; for an unknown program the original message says more.
  if (known && /log ?in|logged|auth|sign in|credential|api key/i.test(r.stderr)) {
    return new UserError('errors.signIn', { name: known.name, command: known.login });
  }
  return new UserError('errors.programFailed', { id, detail: tail(r.stderr) || `exit code ${r.code}` });
}

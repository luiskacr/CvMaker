/** Finding and running AI command-line programs safely. */
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
  if (IS_WINDOWS) {
    dirs.add(path.join(process.env.APPDATA ?? '', 'npm'));
    dirs.add(path.join(process.env.LOCALAPPDATA ?? '', 'Programs'));
  }
  try {
    const nvm = path.join(HOME, '.nvm', 'versions', 'node');
    for (const v of await readdir(nvm)) dirs.add(path.join(nvm, v, 'bin'));
  } catch {
    // No nvm.
  }
  const extensions = IS_WINDOWS ? ['.exe', '.cmd', '.bat', ''] : [''];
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
  return null;
}

/** Windows .cmd/.bat shims can only run through the shell. */
export const needsShell = (bin: string) => IS_WINDOWS && /\.(cmd|bat)$/i.test(bin);

export type ProcessOutput = { code: number | null; stdout: string; stderr: string };

/**
 * Runs a program without a shell, so arguments are never interpreted. The only exception is Windows
 * .cmd shims, which never receive text typed by the person (the prompt always goes through stdin).
 */
export function runProcess(
  bin: string,
  args: string[],
  options: { input?: string; cwd: string; signal?: AbortSignal; timeout?: number },
): Promise<ProcessOutput> {
  return new Promise((resolve, reject) => {
    const shell = needsShell(bin);
    const env = {
      ...process.env,
      PATH: [path.dirname(bin), process.env.PATH].join(path.delimiter),
      NO_COLOR: '1',
      CI: '1',
    };
    const child = spawn(
      shell ? `"${bin}"` : bin,
      shell ? args.map((a) => `"${a.replace(/"/g, '""')}"`) : args,
      {
        cwd: options.cwd,
        env,
        shell,
        windowsHide: true,
      },
    );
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
export function extractAnswer(stdout: string): string {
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
      throw detail
        ? new UserError('errors.programFailed', { id: 'AI', detail })
        : new UserError('errors.aiError');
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
  if (/login|auth|sign in|credential/i.test(r.stderr)) return new UserError('errors.signIn');
  return new UserError('errors.programFailed', { id, detail: tail(r.stderr) || `exit code ${r.code}` });
}

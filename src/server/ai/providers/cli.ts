/**
 * Command-line AI programs. Each one runs without tools, in an empty folder, with the prompt on stdin
 * (except Grok, which only takes it as an argument).
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UserError } from '../../errors.ts';
import { loadTemplate } from '../prompts.ts';
import {
  extractAnswer,
  failure,
  findBinary,
  inEmptyFolder,
  IS_WINDOWS,
  needsShell,
  runProcess,
} from './process.ts';
import type { AiProvider, RunOptions } from './types.ts';

/** Strategy for one CLI: the arguments it needs and how to read its answer. */
type CliStrategy = (
  bin: string,
  prompt: string,
  schema: object,
  o: RunOptions,
  cwd: string,
) => Promise<string>;

const modelArgs = (model: string | undefined, flag = '--model') => (model ? [flag, model] : []);

const STRATEGIES: Record<string, CliStrategy> = {
  async claude(bin, prompt, schema, o, cwd) {
    // Windows shims cannot receive the schema safely through the shell; the prompt already contains it.
    const schemaArgs = needsShell(bin) ? [] : ['--json-schema', JSON.stringify(schema)];
    const args = [
      '-p',
      '--output-format',
      'json',
      ...schemaArgs,
      '--tools',
      '',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--safe-mode',
      ...modelArgs(o.model),
    ];
    const r = await runProcess(bin, args, { input: prompt, cwd, signal: o.signal });
    if (r.code !== 0 && !r.stdout.trim()) throw failure('claude', r);
    return extractAnswer(r.stdout, 'claude');
  },

  async codex(bin, prompt, _schema, o, cwd) {
    const answerFile = path.join(cwd, 'answer.txt');
    const args = [
      'exec',
      '-',
      '--sandbox',
      'read-only',
      '--skip-git-repo-check',
      '--ephemeral',
      '--ignore-user-config',
      '-o',
      answerFile,
      ...modelArgs(o.model, '-m'),
    ];
    const r = await runProcess(bin, args, { input: prompt, cwd, signal: o.signal });
    const answer = await readFile(answerFile, 'utf8').catch(() => '');
    if (r.code === 0 && answer.trim()) return answer;
    if (r.code !== 0 && !r.stdout.trim()) throw failure('codex', r);
    return extractAnswer(r.stdout, 'codex');
  },

  async gemini(bin, prompt, _schema, o, cwd) {
    const args = [
      '-p',
      loadTemplate('system/cli-wrapper'),
      '--output-format',
      'json',
      '--approval-mode',
      'plan',
      ...modelArgs(o.model),
    ];
    const r = await runProcess(bin, args, { input: prompt, cwd, signal: o.signal });
    if (r.code !== 0 && !r.stdout.trim()) throw failure('gemini', r);
    return extractAnswer(r.stdout, 'gemini');
  },

  async agy(bin, prompt, schema, o, cwd) {
    const schemaFile = path.join(cwd, 'schema.json');
    await writeFile(schemaFile, JSON.stringify(schema));
    const args = [
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--json-schema',
      schemaFile,
      '--sandbox',
      ...modelArgs(o.model),
    ];
    const input = `${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`;
    const r = await runProcess(bin, args, { input, cwd, signal: o.signal });
    if (r.code !== 0 && !r.stdout.trim()) throw failure('agy', r);
    return extractAnswer(r.stdout, 'agy');
  },

  // GitHub Copilot CLI: the prompt goes on stdin (with -p, piped input is context). Without permission
  // flags it denies anything that needs approval; shell, file writes, web and its built-in MCP servers are
  // also denied explicitly, and it ignores instruction files.
  async copilot(bin, prompt, _schema, o, cwd) {
    const args = [
      '-p',
      loadTemplate('system/cli-wrapper'),
      '-s',
      '--no-auto-update',
      '--no-ask-user',
      '--no-custom-instructions',
      '--disable-builtin-mcps',
      '--deny-tool=shell',
      '--deny-tool=write',
      '--deny-tool=url',
      ...modelArgs(o.model),
    ];
    const r = await runProcess(bin, args, { input: prompt, cwd, signal: o.signal });
    if (r.code !== 0 && !r.stdout.trim()) throw failure('copilot', r);
    return extractAnswer(r.stdout, 'copilot');
  },

  async grok(bin, prompt, _schema, o, cwd) {
    if (IS_WINDOWS && prompt.length > 30000) {
      throw new UserError('errors.grokWindowsLong');
    }
    const args = [
      '-p',
      prompt,
      '--output-format',
      'json',
      '--no-auto-update',
      '--cwd',
      cwd,
      ...modelArgs(o.model),
    ];
    const r = await runProcess(bin, args, { cwd, signal: o.signal });
    if (r.code !== 0 && !r.stdout.trim()) throw failure('grok', r);
    return extractAnswer(r.stdout, 'grok');
  },
};

export function cliProvider(id: string): AiProvider {
  const strategy = STRATEGIES[id];
  if (!strategy) throw new Error(`No CLI strategy for ${id}`);
  return {
    async detect() {
      const bin = await findBinary(id);
      if (!bin) return { installed: false, version: '', models: [], detail: '' };
      const v = await inEmptyFolder((cwd) => runProcess(bin, ['--version'], { cwd, timeout: 8000 })).catch(
        () => null,
      );
      const version = (v?.stdout || v?.stderr || '').trim().split('\n')[0].slice(0, 60);
      return { installed: true, version, models: [], detail: bin };
    },
    async run(prompt, schema, options) {
      const bin = await findBinary(id);
      if (!bin) throw new UserError('errors.notInstalled', { id });
      return inEmptyFolder((cwd) => strategy(bin, prompt, schema, options, cwd));
    },
  };
}

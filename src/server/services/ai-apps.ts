/**
 * Connecting chat apps and agents to CvMaker over MCP, with one click and the person's permission:
 * CvMaker writes its MCP server into the app's own settings (and removes it on request).
 *
 *   claude-desktop  Claude's desktop app: claude_desktop_config.json → mcpServers.cvmaker
 *   chatgpt         ChatGPT's desktop app and the Codex CLI share ~/.codex/config.toml → [mcp_servers.cvmaker]
 *   claude-code     Claude Code: `claude mcp add-json --scope user cvmaker …`
 *
 * Before the first change a file is copied to <file>.cvmaker-backup. A file that cannot be read is never
 * overwritten. The server runs with the desktop app's own engine (no Node needed) or with this Node.
 */
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MCP_APPS, type McpAppStatus } from '../../core/ai-providers.ts';
import { UserError } from '../errors.ts';
import { findBinary, inEmptyFolder, IS_WINDOWS, runProcess, tail } from '../ai/providers/process.ts';
import { dataDir } from '../storage/store.ts';
import { mcpServerPath } from './inbox.ts';

const NAME = 'cvmaker';
const exists = (p: string) =>
  stat(p).then(
    () => true,
    () => false,
  );
const home = () => os.homedir();
const appData = () => process.env.APPDATA ?? path.join(home(), 'AppData', 'Roaming');
const localAppData = () => process.env.LOCALAPPDATA ?? path.join(home(), 'AppData', 'Local');

/** How a connected app starts CvMaker's MCP server. */
export function mcpLaunch() {
  // The desktop app passes its own executable: with ELECTRON_RUN_AS_NODE it runs scripts like Node.
  const engine = process.env.CVMAKER_NODE;
  return {
    command: engine ?? process.execPath,
    args: [mcpServerPath()],
    env: { CVMAKER_DATA: dataDir(), ...(engine ? { ELECTRON_RUN_AS_NODE: '1' } : {}) },
  };
}

// --- Claude desktop: JSON ---

export const claudeDesktopConfig = () =>
  process.platform === 'darwin'
    ? path.join(home(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
    : IS_WINDOWS
      ? path.join(appData(), 'Claude', 'claude_desktop_config.json')
      : path.join(home(), '.config', 'Claude', 'claude_desktop_config.json');

/** Adds or replaces CvMaker in a Claude desktop config, keeping everything else. */
export function withClaudeServer(text: string | null, launch: ReturnType<typeof mcpLaunch> | null): string {
  let config: Record<string, unknown> = {};
  if (text?.trim()) {
    try {
      config = JSON.parse(text);
    } catch {
      throw new UserError('errors.appConfigUnreadable');
    }
    if (!config || typeof config !== 'object' || Array.isArray(config))
      throw new UserError('errors.appConfigUnreadable');
  }
  const servers = { ...((config.mcpServers as Record<string, unknown>) ?? {}) };
  if (launch) servers[NAME] = launch;
  else delete servers[NAME];
  return `${JSON.stringify({ ...config, mcpServers: servers }, null, 2)}\n`;
}

// --- ChatGPT desktop and Codex: TOML ---

export const codexConfig = () =>
  path.join(process.env.CODEX_HOME ?? path.join(home(), '.codex'), 'config.toml');

const tomlString = (s: string) => JSON.stringify(s); // TOML basic strings use the same escapes.
const OWN_TABLE = new RegExp(`^\\s*\\[mcp_servers\\.${NAME}(\\.[^\\]]+)?\\]\\s*$`);

/** Adds or replaces CvMaker's [mcp_servers.cvmaker] tables in a Codex config, keeping everything else. */
export function withCodexServer(text: string | null, launch: ReturnType<typeof mcpLaunch> | null): string {
  const kept: string[] = [];
  let inOwn = false;
  for (const line of (text ?? '').split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) inOwn = OWN_TABLE.test(line);
    if (!inOwn) kept.push(line);
  }
  const body = kept.join('\n').replace(/\s+$/, '');
  if (!launch) return body ? `${body}\n` : '';
  const block = [
    `[mcp_servers.${NAME}]`,
    `command = ${tomlString(launch.command)}`,
    `args = [${launch.args.map(tomlString).join(', ')}]`,
    '',
    `[mcp_servers.${NAME}.env]`,
    ...Object.entries(launch.env).map(([k, v]) => `${k} = ${tomlString(v)}`),
  ].join('\n');
  return `${body ? `${body}\n\n` : ''}${block}\n`;
}

// --- Files ---

async function readConfig(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new UserError('errors.appConfigUnreadable');
  }
}

/** Writes an app's config: a backup of the original first, then an atomic replace. */
async function writeConfig(file: string, text: string, original: string | null) {
  await mkdir(path.dirname(file), { recursive: true });
  const backup = `${file}.cvmaker-backup`;
  if (original !== null && !(await exists(backup))) await copyFile(file, backup);
  const tmp = `${file}.cvmaker-tmp`;
  await writeFile(tmp, text);
  await rename(tmp, file);
}

// --- The catalog ---

type AppHandler = {
  installed: () => Promise<boolean>;
  connected: () => Promise<boolean>;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
};

const HANDLERS: Record<string, AppHandler> = {
  'claude-desktop': {
    installed: async () =>
      (await exists(path.dirname(claudeDesktopConfig()))) ||
      (process.platform === 'darwin' && (await exists('/Applications/Claude.app'))) ||
      (IS_WINDOWS && (await exists(path.join(localAppData(), 'AnthropicClaude')))),
    connected: async () => (await readConfig(claudeDesktopConfig()))?.includes(`"${NAME}"`) ?? false,
    connect: async () => {
      const original = await readConfig(claudeDesktopConfig());
      await writeConfig(claudeDesktopConfig(), withClaudeServer(original, mcpLaunch()), original);
    },
    disconnect: async () => {
      const original = await readConfig(claudeDesktopConfig());
      if (original !== null)
        await writeConfig(claudeDesktopConfig(), withClaudeServer(original, null), original);
    },
  },
  chatgpt: {
    installed: async () =>
      (await exists(path.dirname(codexConfig()))) ||
      (process.platform === 'darwin' && (await exists('/Applications/ChatGPT.app'))) ||
      !!(await findBinary('codex')),
    connected: async () =>
      ((await readConfig(codexConfig())) ?? '').split(/\r?\n/).some((l) => OWN_TABLE.test(l)),
    connect: async () => {
      const original = await readConfig(codexConfig());
      await writeConfig(codexConfig(), withCodexServer(original, mcpLaunch()), original);
    },
    disconnect: async () => {
      const original = await readConfig(codexConfig());
      if (original !== null) await writeConfig(codexConfig(), withCodexServer(original, null), original);
    },
  },
  'claude-code': {
    installed: async () => !!(await findBinary('claude')),
    connected: async () => {
      try {
        const state = JSON.parse(await readFile(path.join(home(), '.claude.json'), 'utf8'));
        return !!state?.mcpServers?.[NAME];
      } catch {
        return false;
      }
    },
    connect: async () => {
      const launch = mcpLaunch();
      await claudeCli([
        'mcp',
        'add-json',
        '--scope',
        'user',
        NAME,
        JSON.stringify({ type: 'stdio', ...launch }),
      ]);
    },
    disconnect: async () => {
      await claudeCli(['mcp', 'remove', '--scope', 'user', NAME]).catch(() => {});
    },
  },
};

async function claudeCli(args: string[]) {
  const bin = await findBinary('claude');
  if (!bin) throw new UserError('errors.notInstalled', { id: 'Claude Code' });
  const r = await inEmptyFolder((cwd) => runProcess(bin, args, { cwd, timeout: 30_000 }));
  if (r.code !== 0)
    throw new UserError('errors.programFailed', { id: 'claude', detail: tail(r.stderr || r.stdout) });
}

const handler = (id: string) => {
  const h = HANDLERS[id];
  if (!h) throw new UserError('errors.appUnknown');
  return h;
};

/** Every app CvMaker can connect to, whether it is on this computer and whether it is connected. */
export async function listMcpApps(): Promise<McpAppStatus[]> {
  return Promise.all(
    MCP_APPS.map(async (app) => {
      const h = handler(app.id);
      const installed = await h.installed().catch(() => false);
      return { ...app, installed, connected: installed && (await h.connected().catch(() => false)) };
    }),
  );
}

export const connectMcpApp = (id: string) => handler(id).connect();
export const disconnectMcpApp = (id: string) => handler(id).disconnect();

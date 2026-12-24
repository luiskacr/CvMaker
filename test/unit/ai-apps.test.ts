/**
 * Connecting chat apps over MCP writes into their own settings files: other settings must survive, an
 * unreadable file must never be overwritten, and disconnecting removes only CvMaker. Uses a temporary home.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  claudeDesktopConfig,
  codexConfig,
  connectMcpApp,
  disconnectMcpApp,
  mcpLaunch,
  withClaudeServer,
  withCodexServer,
} from '../../src/server/services/ai-apps.ts';

const home = mkdtempSync(path.join(os.tmpdir(), 'cvmaker home '));
const saved = {
  HOME: process.env.HOME,
  USERPROFILE: process.env.USERPROFILE,
  APPDATA: process.env.APPDATA,
  CODEX_HOME: process.env.CODEX_HOME,
};
before(() => {
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.APPDATA = path.join(home, 'AppData', 'Roaming');
  delete process.env.CODEX_HOME;
});
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(home, { recursive: true, force: true });
});

const launch = {
  command: 'C:\\Program Files\\CvMaker\\CvMaker.exe',
  args: ['C:\\x\\mcp.mjs'],
  env: { CVMAKER_DATA: 'C:\\data "quoted"', ELECTRON_RUN_AS_NODE: '1' },
};

describe('Claude desktop settings (JSON)', () => {
  it('adds CvMaker and keeps other servers and settings', () => {
    const before = JSON.stringify({ mcpServers: { other: { command: 'x' } }, theme: 'dark' });
    const after = JSON.parse(withClaudeServer(before, launch));
    assert.deepEqual(after.mcpServers.other, { command: 'x' });
    assert.equal(after.theme, 'dark');
    assert.deepEqual(after.mcpServers.cvmaker, launch);
  });
  it('removes only CvMaker', () => {
    const after = JSON.parse(withClaudeServer(withClaudeServer('{"mcpServers":{"other":{}}}', launch), null));
    assert.deepEqual(Object.keys(after.mcpServers), ['other']);
  });
  it('never overwrites a file it cannot read', () => {
    assert.throws(() => withClaudeServer('{ broken', launch), /could not be read/);
  });
});

describe('ChatGPT desktop and Codex settings (TOML)', () => {
  const existing = 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "x"\n';
  it('adds CvMaker with escaped paths and keeps everything else', () => {
    const text = withCodexServer(existing, launch);
    assert.ok(text.startsWith(existing.trimEnd()));
    assert.match(
      text,
      /\[mcp_servers\.cvmaker\]\ncommand = "C:\\\\Program Files\\\\CvMaker\\\\CvMaker\.exe"/,
    );
    assert.match(text, /CVMAKER_DATA = "C:\\\\data \\"quoted\\""/);
  });
  it('replaces its own tables instead of repeating them, and removes them', () => {
    const twice = withCodexServer(withCodexServer(existing, launch), launch);
    assert.equal(twice.match(/\[mcp_servers\.cvmaker\]/g)?.length, 1);
    assert.equal(twice.match(/\[mcp_servers\.cvmaker\.env\]/g)?.length, 1);
    assert.equal(withCodexServer(twice, null), existing);
  });
});

describe('connecting and disconnecting', () => {
  it('Claude desktop: writes the config, backs up the original once, and disconnects', async () => {
    mkdirSync(path.dirname(claudeDesktopConfig()), { recursive: true });
    writeFileSync(claudeDesktopConfig(), '{"mcpServers":{"other":{"command":"x"}}}');
    await connectMcpApp('claude-desktop');
    const config = JSON.parse(readFileSync(claudeDesktopConfig(), 'utf8'));
    assert.deepEqual(config.mcpServers.cvmaker, mcpLaunch());
    assert.ok(existsSync(`${claudeDesktopConfig()}.cvmaker-backup`));
    await disconnectMcpApp('claude-desktop');
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(claudeDesktopConfig(), 'utf8')).mcpServers), [
      'other',
    ]);
  });

  it('ChatGPT: creates ~/.codex/config.toml if missing', async () => {
    await connectMcpApp('chatgpt');
    assert.match(readFileSync(codexConfig(), 'utf8'), /\[mcp_servers\.cvmaker\]/);
    assert.ok(codexConfig().startsWith(home));
  });

  it('the server is launched with this engine and points at the data folder', () => {
    const l = mcpLaunch();
    assert.equal(l.command, process.execPath);
    assert.match(l.args[0], /mcp\.mjs$/);
    assert.ok(l.env.CVMAKER_DATA);
  });
});

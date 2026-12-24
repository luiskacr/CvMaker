/**
 * Launching AI command-line programs, with stand-ins installed like the real ones: an executable script on
 * macOS and Linux, a .cmd shim on Windows (how npm installs Codex and others), in a folder with spaces.
 */
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { cliProvider } from '../../src/server/ai/providers/cli.ts';
import { runAiRoute } from '../../src/server/ai/providers/index.ts';
import { findBinary, windowsDirs } from '../../src/server/ai/providers/process.ts';

const windows = process.platform === 'win32';
const root = mkdtempSync(path.join(os.tmpdir(), 'cvmaker cli '));
const bin = path.join(root, 'Program Files', 'AI tools');
const savedPath = process.env.PATH;

/** A stand-in that records its arguments and input, and answers like the real program. */
const FAKE = `
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
let input = '';
for await (const chunk of process.stdin) input += chunk;
const record = JSON.stringify({ ok: true, args, input });
const name = import.meta.url.split('/').pop().replace('-fake.mjs', '');
const failure = process.env['FAKE_FAIL_' + name] ?? (process.env.FAKE_FAIL && 'Error: Not logged in. Run \`codex login\`.');
if (failure) { process.stderr.write(failure); process.exit(1); }
const out = args.indexOf('-o');
if (out >= 0) writeFileSync(args[out + 1], record);
else process.stdout.write(JSON.stringify({ result: record }));
`;

function install(name: string) {
  const script = path.join(bin, `${name}-fake.mjs`);
  writeFileSync(script, FAKE);
  if (windows) {
    writeFileSync(path.join(bin, `${name}.cmd`), `@"${process.execPath}" "%~dp0${name}-fake.mjs" %*\r\n`);
  } else {
    const file = path.join(bin, name);
    writeFileSync(file, `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`);
    chmodSync(file, 0o755);
  }
}

before(() => {
  rmSync(bin, { recursive: true, force: true });
  mkdirSync(bin, { recursive: true });
  install('codex');
  install('claude');
  install('copilot');
  process.env.PATH = [bin, savedPath].join(path.delimiter);
});
after(() => {
  process.env.PATH = savedPath;
  delete process.env.FAKE_FAIL;
  rmSync(root, { recursive: true, force: true });
});

const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };
const prompt = 'Résumé of "José": 100% <ready> & {done}\nline two';

describe('AI command-line programs', () => {
  it('finds the installed program (the .cmd shim on Windows)', async () => {
    const found = await findBinary('codex');
    assert.equal(found && path.dirname(found), bin);
    if (windows) assert.match(found!, /codex\.cmd$/i);
  });

  it('Codex: sends the prompt on stdin and reads the answer file', async () => {
    const answer = JSON.parse(await cliProvider('codex').run(prompt, schema, {}));
    assert.equal(answer.input, prompt);
    assert.deepEqual(answer.args.slice(0, 3), ['exec', '-', '--sandbox']);
    assert.ok(answer.args.includes('--skip-git-repo-check'));
  });

  it('Claude: arguments arrive intact, including the JSON schema outside Windows', async () => {
    const answer = JSON.parse(await cliProvider('claude').run(prompt, schema, { model: 'sonnet' }));
    assert.equal(answer.input, prompt);
    assert.ok(answer.args.includes('--model') && answer.args.includes('sonnet'));
    if (!windows) assert.deepEqual(JSON.parse(answer.args[answer.args.indexOf('--json-schema') + 1]), schema);
  });

  it('a program without a session gives the command to sign in', async () => {
    process.env.FAKE_FAIL = '1';
    try {
      await assert.rejects(cliProvider('codex').run(prompt, schema, {}), (e: Error) => {
        assert.match(e.message, /codex login/);
        return true;
      });
    } finally {
      delete process.env.FAKE_FAIL;
    }
  });

  it('GitHub Copilot: prompt on stdin, tools and instruction files denied', async () => {
    const answer = JSON.parse(await cliProvider('copilot').run(prompt, schema, {}));
    assert.equal(answer.input, prompt);
    for (const flag of ['-p', '-s', '--no-custom-instructions', '--disable-builtin-mcps']) {
      assert.ok(answer.args.includes(flag), flag);
    }
    for (const tool of ['shell', 'write', 'url'])
      assert.ok(answer.args.includes(`--deny-tool=${tool}`), tool);
  });

  it('several AIs: when one reaches its limit, the next one answers', async () => {
    process.env.FAKE_FAIL_claude = 'Error: Rate limit reached. Try again later.';
    try {
      const r = await runAiRoute(
        [
          { id: 'claude', model: '' },
          { id: 'codex', model: '' },
        ],
        prompt,
        schema,
      );
      assert.equal(r.used, 'codex');
      assert.equal(r.skipped[0].id, 'claude');
      assert.match(r.skipped[0].error, /limit/);
    } finally {
      delete process.env.FAKE_FAIL_claude;
    }
  });

  it('several AIs: if all fail, says what happened with each', async () => {
    process.env.FAKE_FAIL_claude = 'usage limit reached';
    process.env.FAKE_FAIL_codex = 'Error: Access denied by policy settings';
    try {
      await assert.rejects(
        runAiRoute(
          [
            { id: 'claude', model: '' },
            { id: 'codex', model: '' },
          ],
          prompt,
          schema,
        ),
        (e: Error) => {
          assert.match(e.message, /claude: .*limit/);
          assert.match(e.message, /codex: .*Codex/);
          return true;
        },
      );
    } finally {
      delete process.env.FAKE_FAIL_claude;
      delete process.env.FAKE_FAIL_codex;
    }
  });

  it('knows where Windows installers put these programs', () => {
    const dirs = windowsDirs('codex', { APPDATA: 'A', LOCALAPPDATA: 'L' }, 'H');
    for (const d of [
      path.join('A', 'npm'),
      path.join('L', 'Microsoft', 'WinGet', 'Links'),
      path.join('H', 'scoop', 'shims'),
      path.join('L', 'Volta', 'bin'),
      path.join('L', 'pnpm'),
    ]) {
      assert.ok(dirs.includes(d), d);
    }
  });
});

describe('Windows .cmd shims are never run through cmd.exe with untrusted text', () => {
  it('reads the script that npm and pnpm shims start', async () => {
    const { shimScript } = await import('../../src/server/ai/providers/process.ts');
    const npm =
      '@ECHO off\r\nGOTO start\r\n:start\r\nSETLOCAL\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n';
    assert.equal(
      shimScript(npm, 'C:\\npm'),
      path.join('C:\\npm', 'node_modules\\@openai\\codex\\bin\\codex.js'),
    );
    assert.equal(
      shimScript('@"node" "%~dp0claude-fake.mjs" %*', 'D:\\x'),
      path.join('D:\\x', 'claude-fake.mjs'),
    );
    assert.equal(shimScript('@echo off\r\nsome-other.exe %*', 'C:\\x'), null);
  });

  it('refuses untrusted text for a shim it cannot read', { skip: !windows }, async () => {
    const { runProcess } = await import('../../src/server/ai/providers/process.ts');
    const odd = path.join(bin, 'odd.cmd');
    writeFileSync(odd, '@echo off\r\nexit /b 0\r\n');
    await assert.rejects(runProcess(odd, ['text with "quotes" & more'], { cwd: root }), /cannot start/);
  });
});

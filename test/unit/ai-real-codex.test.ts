/**
 * The real Codex CLI, installed but without a session. Runs only where CVMAKER_REAL_CODEX is set (the Windows
 * CI job installs Codex with npm): it proves CvMaker finds the program, launches it and reads its answer.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectProviders } from '../../src/server/ai/providers/index.ts';
import { cliProvider } from '../../src/server/ai/providers/cli.ts';

describe('real Codex CLI', { skip: !process.env.CVMAKER_REAL_CODEX }, () => {
  it('is detected with its version', async () => {
    const codex = (await detectProviders(true)).find((p) => p.id === 'codex');
    assert.ok(codex?.installed, 'Codex not detected');
    assert.match(codex.version, /\d+\.\d+/);
  });

  it('runs and asks to sign in', async () => {
    await assert.rejects(cliProvider('codex').run('Say hi', { type: 'object' }, {}), (e: Error) => {
      assert.match(e.message, /codex login/);
      return true;
    });
  });
});

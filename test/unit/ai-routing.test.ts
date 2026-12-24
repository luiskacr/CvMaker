/** Several AIs: which program does each task. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TASK_SCHEMAS } from '../../src/core/ai-tasks.ts';
import { aiRoute, EMPTY_PREFS, parsePrefs, TASK_USE } from '../../src/core/ai-routing.ts';

const ids = (r: { id: string }[]) => r.map((s) => s.id);

describe('AI routing', () => {
  it('uses the program chosen for the use, then the order, then any other installed one', () => {
    const prefs = { ...EMPTY_PREFS, order: ['codex', 'claude'], uses: { interview: 'gemini' } };
    assert.deepEqual(ids(aiRoute(prefs, 'interview', ['claude', 'codex', 'gemini', 'copilot'])), [
      'gemini',
      'codex',
      'claude',
      'copilot',
    ]);
    assert.deepEqual(ids(aiRoute(prefs, 'jobs', ['claude', 'codex'])), ['codex', 'claude']);
  });

  it('skips programs that are not installed or turned off, and keeps models', () => {
    const prefs = { ...EMPTY_PREFS, order: ['grok', 'claude'], off: ['codex'], models: { claude: 'sonnet' } };
    assert.deepEqual(aiRoute(prefs, 'jobs', ['claude', 'codex']), [{ id: 'claude', model: 'sonnet' }]);
  });

  it('reads the single program saved by older versions', () => {
    const p = parsePrefs(null, 'codex', { codex: 'gpt-5' });
    assert.deepEqual(p.order, ['codex']);
    assert.equal(p.models.codex, 'gpt-5');
    assert.deepEqual(parsePrefs('not json').order, []);
  });

  it('every task belongs to a use', () => {
    for (const task of Object.keys(TASK_SCHEMAS)) assert.ok(task in TASK_USE, task);
  });
});

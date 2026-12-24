/** Getting-started guide: deciding about AI comes first, and the rest of the steps follow the data. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gettingStarted, type AiSetup, type GuideData } from '../../src/core/guide.ts';
import { translator } from '../../src/core/i18n.ts';

const t = translator('en');
const empty: GuideData = {
  profile: { experience: [], education: [], contact: { name: '' } },
  cv: null,
  career: null,
  linkedin: null,
};
const steps = (ai: AiSetup, d = empty, jobs: { id: string; stage: string; decision: string | null }[] = []) =>
  gettingStarted(d, jobs, ai, t);

describe('getting-started guide', () => {
  it('starts by asking whether to use AI', () => {
    const { essentials } = steps({ chosen: false, mode: 'auto', tested: false });
    assert.deepEqual(
      essentials.map((s) => s.key),
      ['ai', 'profile', 'cv', 'job', 'apply'],
    );
    assert.equal(essentials[0].done, false);
  });

  it('"no AI" and "with a chat" complete the first step at once', () => {
    assert.equal(steps({ chosen: true, mode: 'off', tested: false }).essentials[0].done, true);
    assert.equal(steps({ chosen: true, mode: 'chat', tested: false }).essentials[0].done, true);
  });

  it('with a program, the step asks to connect it until a test works', () => {
    const connecting = steps({ chosen: true, mode: 'auto', tested: false }).essentials[0];
    assert.equal(connecting.done, false);
    assert.equal(connecting.title, t('guide.aiConnectTitle'));
    assert.equal(steps({ chosen: true, mode: 'auto', tested: true }).essentials[0].done, true);
  });

  it('the optional AI steps no longer repeat the AI choice', () => {
    const { aiSteps } = steps({ chosen: true, mode: 'chat', tested: false });
    assert.deepEqual(
      aiSteps.map((s) => s.key),
      ['career', 'analyze', 'linkedin'],
    );
  });

  it('marks steps done from the data', () => {
    const d = { ...empty, profile: { experience: [{}], education: [], contact: { name: 'Ana' } }, cv: {} };
    const { essentials } = steps({ chosen: true, mode: 'off', tested: false }, d, [
      { id: 'j1', stage: 'applied', decision: null },
    ]);
    assert.ok(essentials.every((s) => s.done));
  });
});

/** Results saved by older versions stored warnings as bilingual text; they must still display. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { translator, upgradeMessage } from '../../src/core/i18n.ts';

describe('legacy warnings', () => {
  it('turns known bilingual text into messages', () => {
    assert.deepEqual(upgradeMessage('Cifras sin respaldo / Unsupported numbers: 1, 2'), {
      key: 'warnings.unsupportedNumbers',
      params: { numbers: '1, 2' },
    });
  });
  it('keeps unknown text and existing messages as they are', () => {
    assert.equal(upgradeMessage('Algo distinto'), 'Algo distinto');
    assert.deepEqual(upgradeMessage({ key: 'warnings.noEvidence' }), { key: 'warnings.noEvidence' });
  });
  it('the translator never throws on a missing key', () => {
    assert.equal(translator('es')(undefined as never), '');
  });
});

describe('translator', () => {
  it('is the same function for the same language (stable for React effects)', () => {
    assert.equal(translator('es'), translator('es'));
    assert.notEqual(translator('es'), translator('en'));
  });
});

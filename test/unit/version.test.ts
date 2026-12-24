/** Before 1.0 the app says it is a beta, in the app and on GitHub. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { APP_VERSION, isBeta } from '../../src/core/version.ts';

const root = path.resolve(import.meta.dirname, '../..');

describe('beta', () => {
  it('versions before 1.0 are betas', () => {
    assert.equal(isBeta('0.2.0'), true);
    assert.equal(isBeta('1.0.0'), false);
    assert.equal(APP_VERSION, JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version);
  });

  it('the README and every release say so while it is a beta', () => {
    if (!isBeta()) return;
    assert.match(readFileSync(path.join(root, 'README.md'), 'utf8'), /\[!WARNING\][\s\S]*beta/i);
    assert.match(readFileSync(path.join(root, '.github/release-notes.md'), 'utf8'), /beta/i);
  });
});

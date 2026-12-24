/** The guided tour explains every entry of the menu, in every language. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LANGUAGES, translator } from '../../src/core/i18n.ts';
import { NAV_STEPS } from '../../src/core/tour.ts';

const shell = readFileSync(path.resolve(import.meta.dirname, '../../src/ui/shell.tsx'), 'utf8');
/** Menu entries: ['/profile', …] in the nav list and link(['/settings', …]) below it. */
const menu = [...shell.matchAll(/\[\s*'(\/[a-z]*|)',\s*(?:t\(|')/g)].map((m) => `nav${m[1] || '/home'}`);

describe('guided tour', () => {
  it('has texts for every menu entry', () => {
    assert.ok(menu.length >= 10, `menu entries found: ${menu.join(', ')}`);
    for (const target of menu) assert.ok(target in NAV_STEPS, `${target} has no tour step`);
  });

  it('has every text in every language', () => {
    for (const lang of LANGUAGES) {
      const t = translator(lang);
      for (const [title, text] of Object.values(NAV_STEPS)) {
        assert.notEqual(t(title), title);
        assert.notEqual(t(text), text);
      }
    }
  });
});

/** The in-app manual: every text exists in every language, every page exists, every target is marked. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LANGUAGES, translator } from '../../src/core/i18n.ts';
import { MANUAL, searchManual } from '../../src/core/manual.ts';

const root = path.resolve(import.meta.dirname, '../..');
const uiFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? uiFiles(path.join(dir, e.name))
      : /\.tsx?$/.test(e.name)
        ? [path.join(dir, e.name)]
        : [],
  );
const ui = uiFiles(path.join(root, 'src/ui'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

describe('in-app manual', () => {
  it('has every text in every language', () => {
    for (const lang of LANGUAGES) {
      const t = translator(lang);
      for (const topic of MANUAL) {
        for (const key of [topic.title, topic.intro, ...topic.steps.map((s) => s.text)]) {
          assert.notEqual(t(key), key, `${lang}: ${key}`);
        }
      }
    }
  });

  it('links only to pages that exist', () => {
    for (const step of MANUAL.flatMap((t) => t.steps)) {
      if (step.href === undefined) continue;
      const page = step.href.split('?')[0];
      assert.ok(existsSync(path.join(root, 'src/app/p/[id]', page, 'page.tsx')), `missing page ${step.href}`);
    }
  });

  it('points only at elements marked in the interface', () => {
    const targets = new Set(MANUAL.flatMap((t) => t.steps).flatMap((s) => (s.show ? [s.show] : [])));
    for (const target of targets) {
      const nav = target.startsWith('nav/');
      assert.ok(
        nav ? ui.includes('data-tour={`nav${') : ui.includes(`"${target}"`),
        `no element marked data-tour="${target}"`,
      );
    }
  });

  it('finds topics by words, ignoring accents', () => {
    const t = translator('es');
    assert.ok(searchManual('feriados', t).some((x) => x.id === 'calendar'));
    assert.ok(searchManual('sesion', t).some((x) => x.id === 'ai'));
    assert.equal(searchManual('', t).length, MANUAL.length);
    assert.equal(searchManual('zzzz', t).length, 0);
  });
});

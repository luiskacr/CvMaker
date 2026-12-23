/**
 * Translations live in src/locales/<lang>.json. Every language must have every key of the default
 * language with the same placeholders, so a translator cannot break a text by accident.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  allKeys,
  DEFAULT_LANG,
  isLanguage,
  languageInfo,
  LANGUAGES,
  translator,
} from '../../src/core/i18n.ts';
import { formatDates, sectionTitle } from '../../src/core/profile.ts';
import { TEMPLATES, templateName, templateUse } from '../../src/core/templates.ts';
import { PIPELINES, QUICK_STEPS } from '../../src/core/pipeline.ts';

const localesDir = path.resolve(import.meta.dirname, '../../src/locales');
const read = (lang: string): Record<string, Record<string, string>> =>
  JSON.parse(readFileSync(path.join(localesDir, `${lang}.json`), 'utf8'));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('locale files', () => {
  it('every file in src/locales is registered', () => {
    const files = readdirSync(localesDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5));
    assert.deepEqual(files.sort(), [...LANGUAGES].sort());
  });

  for (const lang of LANGUAGES.filter((l) => l !== DEFAULT_LANG)) {
    it(`${lang} has exactly the keys of ${DEFAULT_LANG}, with the same placeholders`, () => {
      assert.deepEqual(allKeys(lang).sort(), allKeys(DEFAULT_LANG).sort());
      const base = read(DEFAULT_LANG);
      const other = read(lang);
      for (const [ns, entries] of Object.entries(base)) {
        for (const [key, text] of Object.entries(entries)) {
          assert.deepEqual(placeholders(other[ns][key]), placeholders(text), `${ns}.${key}`);
        }
      }
    });
  }

  it('no text is empty', () => {
    for (const lang of LANGUAGES) {
      for (const [ns, entries] of Object.entries(read(lang))) {
        for (const [key, text] of Object.entries(entries)) assert.ok(text.trim(), `${lang}: ${ns}.${key}`);
      }
    }
  });

  it('every language declares its name and locale', () => {
    for (const lang of LANGUAGES) {
      const info = languageInfo(lang);
      assert.ok(info.name && info.englishName && info.locale, lang);
      assert.doesNotThrow(() => new Intl.DateTimeFormat(info.locale));
    }
  });
});

describe('translator', () => {
  it('fills placeholders and falls back to English, then to the key', () => {
    assert.equal(translator('es')('errors.siteStatus', { status: 503 }), 'El sitio respondió 503');
    assert.equal(translator('en')('errors.siteStatus', { status: 503 }), 'The site answered 503');
    assert.equal(translator('xx')('errors.siteStatus', { status: 1 }), 'The site answered 1');
    assert.equal(translator('en')('nope.missing' as never), 'nope.missing');
    assert.ok(isLanguage('es') && !isLanguage('xx') && !isLanguage(undefined));
  });

  it('keys built at runtime (templates, pipelines) exist in every language', () => {
    for (const lang of LANGUAGES) {
      const t = translator(lang);
      for (const tpl of TEMPLATES) {
        assert.doesNotMatch(templateName(tpl.id, t), /^templates\./, `${lang} ${tpl.id}`);
        assert.doesNotMatch(templateUse(tpl.id, t), /^templates\./, `${lang} ${tpl.id}`);
      }
      for (const key of [...PIPELINES.flatMap((p) => [p.name, ...p.steps.map(([s]) => s)]), ...QUICK_STEPS]) {
        assert.notEqual(t(key), key, `${lang} ${key}`);
      }
    }
  });

  it('CV texts follow the CV language', () => {
    assert.equal(sectionTitle('experience', 'es'), 'Experiencia');
    assert.equal(sectionTitle('experience', 'en'), 'Experience');
    assert.equal(formatDates('2021-03', '', 'es', true), 'mar 2021 – Actualidad');
    assert.equal(formatDates('2021-03', '2022-11', 'en', true), 'Mar 2021 – Nov 2022');
    assert.equal(formatDates('2013', '2017', 'en', false), '2013 – 2017');
  });
});

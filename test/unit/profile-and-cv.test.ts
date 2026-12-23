import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { atsCompare, atsRead } from '../../src/core/ats.ts';
import { compareDocs } from '../../src/core/compare.ts';
import { at, cvTexts, move } from '../../src/core/cv-paths.ts';
import { translator } from '../../src/core/i18n.ts';
import {
  buildCv,
  checkClaim,
  diffProfile,
  ensureIds,
  evidence,
  formatDates,
  profileIssues,
} from '../../src/core/profile.ts';
import { cvMarkdown, cvReadingOrder, renderCv } from '../../src/core/render.ts';
import { profile } from '../helpers/fixtures.ts';
import { texts } from '../helpers/i18n.ts';

describe('profile', () => {
  it('gives every item a unique, stable id', () => {
    const ids = [...evidence(profile).keys()];
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(ensureIds(profile), profile);
  });

  it('keeps existing ids and fixes duplicated or malformed ones', () => {
    const p = structuredClone(profile);
    p.experience[1].id = p.experience[0].id;
    p.skills[0].id = 'My Skill!';
    const fixed = ensureIds(p);
    assert.equal(fixed.experience[0].id, 'exp-1');
    assert.notEqual(fixed.experience[1].id, 'exp-1');
    assert.equal(fixed.skills[0].id, 'my-skill-');
  });

  it('detects invented numbers and unknown evidence in claims', () => {
    const ev = evidence(profile);
    const bullet = profile.experience[0].bullets[0].id;
    assert.deepEqual(checkClaim('Lowered the wait from 40 s to 2 s', [bullet], ev), []);
    assert.deepEqual(texts(checkClaim('Improved it 95%', [bullet], ev)), ['Unsupported numbers: 95']);
    assert.deepEqual(texts(checkClaim('Hello', ['nope'], ev)), ['Unknown evidence: nope']);
    assert.deepEqual(texts(checkClaim('Hello', [], ev)), ['No evidence']);
  });

  it('flags missing data, wrong dates and employment gaps', () => {
    assert.ok(texts(profileIssues(profile)).some((x) => x.includes('2020-02')));
    const bad = structuredClone(profile);
    bad.experience[1].end = '2010';
    bad.contact.email = 'not-an-email';
    const issues = profileIssues(bad);
    assert.ok(texts(issues).includes('Developer · Beta: ends before it starts.'));
    assert.ok(texts(issues).includes('A valid email is missing.'));
  });

  it('formats dates in both languages', () => {
    assert.equal(formatDates('2021-03', '', 'es', true), 'mar 2021 – Actualidad');
    assert.equal(formatDates('2021-03', '2022-11', 'en', true), 'Mar 2021 – Nov 2022');
    assert.equal(formatDates('2013', '2017', 'en', false), '2013 – 2017');
  });

  it('shows what an import would add and remove', () => {
    const next = structuredClone(profile);
    next.headline = 'Staff Engineer';
    const diff = diffProfile(profile, next);
    assert.deepEqual(diff, { added: ['Staff Engineer'], removed: ['Senior Software Engineer'] });
  });
});

describe('CV', () => {
  const cv = buildCv(profile, { language: 'en', template: 'harvard', paper: 'Letter' });

  it('orders sections as the template recommends', () => {
    assert.deepEqual(
      cv.sections.map((s) => s.key),
      ['summary', 'education', 'experience', 'skills', 'certifications', 'languages'],
    );
    const tech = buildCv(profile, { language: 'en', template: 'tech', paper: 'Letter' });
    assert.equal(tech.sections[1].key, 'skills');
  });

  it('every reviewable text has a path the editor can resolve', () => {
    for (const x of cvTexts(cv)) assert.equal(at(cv, x.path)?.get(), x.text, x.path);
    for (const [, path] of renderCv(cv, true).matchAll(/data-path="([^"]+)"/g)) assert.ok(at(cv, path), path);
  });

  it('edits and reorders through paths', () => {
    const copy = structuredClone(cv);
    at(copy, 'header.headline')!.set('Architect');
    assert.equal(copy.header.headline, 'Architect');
    const exp = copy.sections.find((s) => s.key === 'experience')!;
    const [first, second] = exp.entries.map((e) => e.id);
    move(exp.entries, first, 1);
    assert.deepEqual(
      exp.entries.map((e) => e.id),
      [second, first],
    );
    assert.equal(at(copy, 'header.nothing'), null);
    assert.equal(at(copy, 's.missing.title'), null);
  });

  it('escapes HTML from the data', () => {
    const html = renderCv(cv);
    assert.ok(!html.includes('<junior>'));
    assert.ok(html.includes('&lt;junior&gt;'));
  });

  it('exports Markdown', () => {
    const md = cvMarkdown(cv);
    assert.ok(md.startsWith('# Ana Núñez Peña\n\nSenior Software Engineer\n\n'));
    assert.ok(md.includes('### Senior Engineer, Acme'));
  });

  it('compares versions: changed, added and removed rows, with labels in the UI language', () => {
    const b = structuredClone(cv);
    const exp = b.sections.find((s) => s.key === 'experience')!;
    exp.entries[0].bullets[0].text = 'Changed';
    exp.entries[0].bullets.push({ id: 'new', text: 'New achievement', evidence: [] });
    exp.entries[1].bullets.splice(0, 1);
    const rows = compareDocs(cv, b, translator('en'));
    const count = (status: string) => rows.filter((r) => r.status === status).length;
    assert.deepEqual([count('changed'), count('added'), count('removed')], [1, 1, 1]);
    assert.equal(rows.find((r) => r.key === 'h.name')?.label, 'Name');
  });

  it('reads extracted text like an ATS would', () => {
    // What a PDF extraction returns: the texts in reading order, one per line.
    const text = cvReadingOrder(cv).join('\n');
    const read = atsRead(text);
    assert.equal(read.email, 'ana@example.com');
    assert.ok(read.sections.includes('experience') && read.sections.includes('education'));
    assert.ok(read.links.includes('linkedin.com/in/ana-example'));
    assert.ok(
      atsCompare(cv, read, text).every((c) => c.ok),
      JSON.stringify(atsCompare(cv, read, text)),
    );
  });
});

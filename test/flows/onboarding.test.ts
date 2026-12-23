/**
 * Flow: a new person sets up CvMaker.
 * Create the person → add a CV as text → import it with an AI answer (pasted, no model involved)
 * → save the profile → create the general CV → edit it → export it.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSamplePerson, expectStatus, get, post, put, useTempData } from '../helpers/api.ts';
import { config, profile } from '../helpers/fixtures.ts';
import { texts } from '../helpers/i18n.ts';

const dataDir = useTempData();

describe('onboarding flow', () => {
  let id = '';

  it('creates a person and lists it', async () => {
    id = expectStatus(await post('/people', { name: 'Ana Núñez', uiLanguage: 'en', cvLanguage: 'en' })).id;
    assert.equal(id, 'ana-nunez');
    assert.deepEqual(expectStatus(await get('/people')), [{ id: 'ana-nunez', name: 'Ana Núñez' }]);
  });

  it('never reuses the folder of a person with the same name', async () => {
    const second = expectStatus(await post('/people', { name: 'Ana Núñez' })).id;
    assert.equal(second, 'ana-nunez-2');
  });

  it('rejects an invalid person config', async () => {
    assert.equal((await post('/people', { name: '' })).status, 400);
  });

  it('adds a CV source from pasted text and rejects very short texts', async () => {
    const form = new FormData();
    form.set('kind', 'cv');
    form.set('text', 'Ana Núñez — Senior Engineer at Acme since 2021. Node.js, PostgreSQL, AWS.');
    const { sources } = expectStatus(await post(`/people/${id}/source`, form));
    assert.equal(sources.length, 1);
    assert.match(sources[0], /^cv-\d{8}-\d{6}-\d{3}\.md$/);

    const short = new FormData();
    short.set('text', 'too short');
    assert.equal((await post(`/people/${id}/source`, short)).status, 400);
  });

  it('prepares the import prompt with the source as untrusted data', async () => {
    const { prompt, command } = expectStatus(await post(`/people/${id}/task/import`));
    assert.match(command, /^Do the task data\/people\/ana-nunez\/tasks\/import\.md$/);
    assert.ok(prompt.includes('<data name="cv-'));
    assert.ok(prompt.includes('Senior Engineer at Acme'));
    assert.ok(existsSync(`${dataDir}/people/${id}/tasks/import.md`));
  });

  it('loads a pasted AI answer, shows what would change and does not save it yet', async () => {
    const answer =
      'Here it is:\n```json\n' +
      JSON.stringify({ profile, conflicts: [], questions: ['Team size?'] }) +
      '\n```';
    const result = expectStatus(await post(`/people/${id}/result/import`, { text: answer }));
    assert.equal(result.profile.contact.email, 'ana@example.com');
    assert.ok(result.diff.added.includes('ana@example.com'));
    assert.deepEqual(result.questions, ['Team size?']);
    // The person has not accepted it yet: the stored profile is still empty.
    const person = expectStatus(await get(`/people/${id}`));
    assert.equal(person.profile.contact.email, '');
  });

  it('rejects a broken AI answer with a clear message', async () => {
    const res = await post(`/people/${id}/result/import`, { text: '{"profile": {}' });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /incomplete or broken/);
  });

  it('saves the accepted profile with stable ids and reports data issues', async () => {
    const saved = expectStatus(await put(`/people/${id}/profile`, { ...profile, replace: true }));
    assert.equal(saved.profile.experience[0].id, 'exp-1');
    assert.ok(!saved.issues.some((i: { level: string }) => i.level === 'error'));
    // Employment gap between 2020-02 and 2021-03 is flagged as information.
    assert.ok(texts(saved.issues).some((x) => x.includes('gap')));
    assert.ok(existsSync(`${dataDir}/people/${id}/history`));
  });

  it('creates the general CV from the profile with evidence on every bullet', async () => {
    const { cv } = expectStatus(await post(`/people/${id}/cv-create`, { language: 'en' }));
    assert.equal(cv.header.name, 'Ana Núñez Peña');
    const experience = cv.sections.find((s: { key: string }) => s.key === 'experience');
    assert.ok(experience.entries[0].bullets.every((b: { evidence: string[] }) => b.evidence.length === 1));
  });

  it('saves edits to the CV and exports it to Markdown', async () => {
    const person = expectStatus(await get(`/people/${id}`));
    const cv = { ...person.cv, header: { ...person.cv.header, headline: 'Staff Engineer' } };
    expectStatus(await put(`/people/${id}/cv`, cv));
    const { file, checks } = expectStatus(await post(`/people/${id}/export`, { cv, format: 'md' }));
    assert.match(file, /^Ana-Nunez-Pena-Staff-Engineer-EN-.*\.md$/);
    assert.deepEqual(checks, []);
    const content = readFileSync(`${dataDir}/people/${id}/exports/${file}`, 'utf8');
    assert.ok(content.startsWith('# Ana Núñez Peña\n\nStaff Engineer'));

    const download = await get(`/people/${id}/file/${encodeURIComponent(file)}`);
    assert.equal(download.status, 200);
    assert.match(download.headers.get('content-disposition') ?? '', /Ana-Nunez-Pena-Staff-Engineer-EN\.md/);
  });

  it('rejects an unknown export format', async () => {
    const person = expectStatus(await get(`/people/${id}`));
    assert.equal((await post(`/people/${id}/export`, { cv: person.cv, format: 'exe' })).status, 400);
  });

  it('updates settings and goals', async () => {
    expectStatus(
      await put(`/people/${id}/config`, { ...config, name: 'Ana Núñez', markets: ['cr', 'remote'] }),
    );
    expectStatus(await put(`/people/${id}/goals`, { targets: ['Engineering Manager'], notes: '' }));
    const person = expectStatus(await get(`/people/${id}`));
    assert.deepEqual(person.config.markets, ['cr', 'remote']);
    assert.deepEqual(person.goals.targets, ['Engineering Manager']);
  });

  it('can create a person with the helper used by other flows', async () => {
    const other = await createSamplePerson({ name: 'Luis' }, profile);
    assert.equal(other, 'luis');
  });
});

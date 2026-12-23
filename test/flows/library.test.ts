/**
 * Flow: the document library. Create a CV from the profile → edit and save versions → branch it
 * → restore an old version → letters → rename and delete.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSamplePerson, del, expectStatus, get, post, put, useTempData } from '../helpers/api.ts';
import { config, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('document library flow', async () => {
  const id = await createSamplePerson(config, profile);
  const base = `/people/${id}/docs`;

  it('creates the general CV from the profile and mirrors it to cv-general.json', async () => {
    const doc = expectStatus(await post(base, { name: 'General', kind: 'cv' })).id;
    assert.equal(doc, 'general');
    const general = JSON.parse(readFileSync(`${dataDir}/people/${id}/cv-general.json`, 'utf8'));
    assert.equal(general.header.name, 'Ana Núñez Peña');
    const [entry] = expectStatus(await get(base));
    assert.equal(entry.versions, 1);
  });

  it('requires a name', async () => {
    assert.equal((await post(base, { name: '  ', kind: 'cv' })).status, 400);
  });

  it('saves edits, commits a version and lists versions newest first', async () => {
    const { doc } = expectStatus(await get(`${base}/general`));
    expectStatus(
      await put(`${base}/general/cv`, { ...doc, header: { ...doc.header, headline: 'Architect' } }),
    );
    const general = JSON.parse(readFileSync(`${dataDir}/people/${id}/cv-general.json`, 'utf8'));
    assert.equal(general.header.headline, 'Architect', 'the general document keeps cv-general.json in sync');
    expectStatus(await post(`${base}/general/commit`, { message: 'Architect headline' }));
    const versions = expectStatus(await get(`${base}/general/versions`));
    assert.equal(versions.length, 2);
    assert.equal(versions[0].message, 'Architect headline');
  });

  it('branches a document and keeps track of its parent', async () => {
    const branch = expectStatus(
      await post(base, { name: 'Architect to IBM', kind: 'cv', from: 'general' }),
    ).id;
    assert.equal(branch, 'architect_to_ibm');
    const { meta, doc } = expectStatus(await get(`${base}/${branch}`));
    assert.equal(meta.parent, 'general');
    assert.equal(doc.header.headline, 'Architect');
  });

  it('cannot branch a letter from a CV', async () => {
    assert.equal((await post(base, { name: 'Letter', kind: 'letter', from: 'general' })).status, 400);
  });

  it('restores an old version without losing the current one', async () => {
    const versions = expectStatus(await get(`${base}/general/versions`));
    const first = versions.at(-1).id;
    const restored = expectStatus(await post(`${base}/general/restore`, { version: first }));
    assert.equal(restored.doc.header.headline, 'Senior Software Engineer');
    const after = expectStatus(await get(`${base}/general/versions`));
    assert.equal(after.length, versions.length + 2);
    assert.equal(after[0].message, `Restored version from ${first.slice(0, 8)}`);
    assert.equal(after[1].message, 'Before restoring');
    const old = expectStatus(await get(`${base}/general/versions/${versions[0].id}`));
    assert.equal(old.header.headline, 'Architect');
  });

  it('creates and exports a cover letter, which records the export as a version', async () => {
    const letter = expectStatus(await post(base, { name: 'Cover letter', kind: 'letter' })).id;
    const { doc } = expectStatus(await get(`${base}/${letter}`));
    assert.equal(doc.closing, 'Kind regards,');
    assert.equal(doc.signature, 'Ana Núñez Peña');
    const edited = { ...doc, body: 'First paragraph.\n\nSecond paragraph.' };
    expectStatus(await put(`${base}/${letter}/cv`, edited));
    const { file } = expectStatus(await post(`${base}/${letter}/export`, { cv: edited, format: 'md' }));
    assert.match(file, /^ana-nunez-pena-cover-letter-.*\.md$/);
    const versions = expectStatus(await get(`${base}/${letter}/versions`));
    assert.match(versions[0].message, /^Exported: /);
  });

  it('AI tasks and ATS reading are only for CVs', async () => {
    assert.equal((await post(`${base}/cover_letter/task/cv`)).status, 404);
    assert.equal((await post(`${base}/cover_letter/ats`, { cv: {} })).status, 404);
  });

  it('runs the CV review task on a library document', async () => {
    const { prompt } = expectStatus(await post(`${base}/architect_to_ibm/task/cv`));
    assert.ok(prompt.includes('<data name="CV texts">'));
    assert.ok(prompt.includes('"Architect"'));
  });

  it('renames and deletes documents (deleted ones go to the trash)', async () => {
    expectStatus(await put(`${base}/architect_to_ibm/meta`, { name: 'IBM' }));
    assert.equal(expectStatus(await get(`${base}/architect_to_ibm`)).meta.name, 'IBM');
    expectStatus(await del(`${base}/architect_to_ibm`));
    assert.equal((await get(`${base}/architect_to_ibm`)).status, 404);
    assert.deepEqual(
      expectStatus(await get(base)).map((d: { id: string }) => d.id),
      ['general', 'cover_letter'],
    );
  });

  it('rejects invalid document ids and versions', async () => {
    assert.equal((await get(`${base}/..%2F..%2Fsecret`)).status, 400);
    assert.equal((await get(`${base}/general/versions/abc`)).status, 400);
  });
});

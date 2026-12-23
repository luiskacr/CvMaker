/**
 * Flow: moving data between computers (export and import), plus the API's security boundaries.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { call, createSamplePerson, expectStatus, get, post, put, useTempData } from '../helpers/api.ts';
import { config, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('export and import', async () => {
  const id = await createSamplePerson(config, profile);
  await get(`/people/${id}/agent`); // creates the agent token

  it('exports a person as a zip without the agent token', async () => {
    const res = await get(`/data/export?person=${id}`);
    assert.equal(res.status, 200);
    const names = Object.keys(unzipSync(res.body));
    assert.ok(names.includes('cvmaker.json'));
    assert.ok(names.includes(`people/${id}/profile.yml`));
    assert.ok(!names.some((n) => n.includes('agent-token')));
  });

  it('imports an export as a new copy and never overwrites an existing person', async () => {
    const zip = (await get(`/data/export?person=${id}`)).body as Uint8Array;
    const form = new FormData();
    form.set('file', new File([new Uint8Array(zip)], 'export.zip'));
    assert.deepEqual(expectStatus(await post('/data/import', form)), [{ id: `${id}-imported`, from: id }]);
    assert.equal(
      readFileSync(`${dataDir}/people/${id}-imported/profile.yml`, 'utf8'),
      readFileSync(`${dataDir}/people/${id}/profile.yml`, 'utf8'),
    );
  });

  it('rejects files that are not CvMaker exports and paths that try to escape', async () => {
    const upload = async (data: Uint8Array) => {
      const form = new FormData();
      form.set('file', new File([new Uint8Array(data)], 'x.zip'));
      return post('/data/import', form);
    };
    assert.match((await upload(strToU8('not a zip'))).body.error, /zip/);
    assert.match((await upload(zipSync({ 'other.txt': strToU8('x') }))).body.error, /CvMaker/);
    const evil = zipSync({
      'cvmaker.json': strToU8('{}'),
      'people/x/config.yml': strToU8('name: x'),
      'people/x/../../evil.txt': strToU8('x'),
    });
    assert.match((await upload(evil)).body.error, /Invalid path/);
  });
});

describe('API security', async () => {
  const id = await createSamplePerson({ name: 'Security' }, profile);

  it('only answers requests for localhost', async () => {
    const res = await call('GET', '/people', undefined, { headers: { host: 'evil.example' } });
    assert.equal(res.status, 403);
  });

  it('refuses requests from other websites (CSRF)', async () => {
    const res = await call(
      'POST',
      '/people',
      { name: 'X' },
      { headers: { origin: 'http://evil.example', 'sec-fetch-site': 'cross-site' } },
    );
    assert.equal(res.status, 403);
  });

  it('allows opening a download link directly, but only for GET', async () => {
    assert.equal(
      (await call('GET', '/people', undefined, { headers: { 'sec-fetch-site': 'none' } })).status,
      200,
    );
    assert.equal(
      (await call('POST', '/people', { name: 'X' }, { headers: { 'sec-fetch-site': 'none' } })).status,
      403,
    );
  });

  it('rejects unsafe ids before touching the disk', async () => {
    assert.equal((await get('/people/..%2F..%2Fetc')).status, 400);
    assert.equal((await get(`/people/${id}/jobs/..%2F..%2Fsecret`)).status, 400);
    assert.equal((await post(`/people/${id}/source/delete`, { name: '../profile.yml' })).status, 400);
    assert.equal((await get(`/people/${id}/file/..%2Fprofile.yml`)).status, 404);
  });

  it('answers 404 for unknown routes and people', async () => {
    assert.equal((await get('/nothing/here')).status, 404);
    assert.equal((await get('/people/nobody')).status, 404);
  });

  it('rejects invalid data with 400 instead of saving it', async () => {
    assert.equal((await put(`/people/${id}/salary`, { minimum: -5 })).status, 400);
    assert.equal((await put(`/people/${id}/stories`, [{ title: 1 }])).status, 400);
  });
});

/** Deleting a profile created by mistake: it leaves the list, and its folder is kept in the trash. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { del, expectStatus, get, post, useTempData } from '../helpers/api.ts';
import { config } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('deleting a profile', () => {
  it('removes it from the list and keeps its folder in the trash', async () => {
    const { id: keep } = expectStatus(await post('/people', { ...config, name: 'Keep Me' }));
    const { id } = expectStatus(await post('/people', { ...config, name: 'Created By Mistake' }));
    expectStatus(await del(`/people/${id}`));

    const people = expectStatus(await get('/people')) as { id: string }[];
    assert.deepEqual(
      people.map((p) => p.id),
      [keep],
    );
    assert.equal((await get(`/people/${id}`)).status, 404);
    assert.ok(!existsSync(path.join(dataDir, 'people', id)));
    const trashed = readdirSync(path.join(dataDir, 'trash', 'people'));
    assert.equal(trashed.length, 1);
    assert.ok(trashed[0].endsWith(`-${id}`));
    assert.ok(existsSync(path.join(dataDir, 'trash', 'people', trashed[0], 'config.yml')));
  });

  it('rejects unknown and unsafe ids', async () => {
    assert.equal((await del('/people/nobody')).status, 404);
    assert.notEqual((await del('/people/..%2F..%2Fetc')).status, 200);
  });
});

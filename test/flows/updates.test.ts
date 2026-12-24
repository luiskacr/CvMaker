/** Checking for a new version against the repository's latest GitHub release (no data about the person). */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { expectStatus, get, useTempData } from '../helpers/api.ts';

useTempData();

describe('update check', () => {
  const realFetch = globalThis.fetch;
  const asked: string[] = [];
  after(() => (globalThis.fetch = realFetch));
  const github = (answer: () => Response) => {
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      asked.push(`${url} ${JSON.stringify(init?.headers ?? {})}`);
      return answer();
    }) as typeof fetch;
  };

  it('reports a newer release with what changed', async () => {
    process.env.CVMAKER_VERSION = '0.1.0';
    github(() =>
      Response.json({
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/luiskacr/CvMaker/releases/tag/v0.2.0',
        published_at: '2026-12-30T10:00:00Z',
        body: "## What's Changed\n* Guided tour by @someone in https://github.com/x/pull/6\n",
        assets: [],
      }),
    );
    const info = expectStatus(await get('/update?force=1'));
    assert.equal(info.available, true);
    assert.equal(info.latest, '0.2.0');
    assert.deepEqual(info.highlights, ['Guided tour']);
    // Only GitHub's public API, with no cookies, tokens or personal data.
    assert.match(asked.at(-1)!, /^https:\/\/api\.github\.com\/repos\/luiskacr\/CvMaker\/releases\/latest /);
    assert.doesNotMatch(asked.at(-1)!, /cookie|authorization/i);
  });

  it('is up to date when there are no releases yet', async () => {
    github(() => new Response('', { status: 404 }));
    assert.equal(expectStatus(await get('/update?force=1')).available, false);
  });

  it('says so when GitHub cannot be reached', async () => {
    globalThis.fetch = (async () => {
      throw new Error('offline');
    }) as typeof fetch;
    const res = await get('/update?force=1');
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'errors.updateUnreachable');
    delete process.env.CVMAKER_VERSION;
  });
});

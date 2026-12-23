/**
 * Flow: the market catalog is open. Bundled countries and regions come from /markets; the person can add
 * their own, add sites to any market, and restore a bundled one. Server messages follow the request language.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Market, siteSearchUrl } from '../../src/core/markets.ts';
import { call, createSamplePerson, del, expectStatus, get, post, put, useTempData } from '../helpers/api.ts';
import { posting, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('bundled catalog', () => {
  it('every file in /markets is valid and its id matches the file name', () => {
    const dir = path.resolve(import.meta.dirname, '../../markets');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const market = Market.parse(JSON.parse(readFileSync(path.join(dir, file), 'utf8')));
      assert.equal(`${market.id}.json`, file);
      assert.ok(market.sites.length, `${file} has no sites`);
    }
  });

  it('builds search links from a site search URL or a web search limited to the site', () => {
    const market = { place: 'Costa Rica' };
    const linkedin = {
      name: 'LinkedIn',
      url: 'https://www.linkedin.com/jobs/',
      kind: 'general' as const,
      note: '',
      searchUrl: 'https://www.linkedin.com/jobs/search/?keywords={query}&location={place}',
    };
    assert.equal(
      siteSearchUrl(linkedin, 'Tech Lead', market),
      'https://www.linkedin.com/jobs/search/?keywords=Tech%20Lead&location=Costa%20Rica',
    );
    const other = { ...linkedin, url: 'https://www.example-jobs.com', searchUrl: '' };
    assert.equal(
      siteSearchUrl(other, 'QA', market),
      'https://www.google.com/search?q=site%3Aexample-jobs.com%20QA',
    );
  });
});

describe('market catalog flow', async () => {
  it('lists bundled markets sorted by name in the request language', async () => {
    const en = expectStatus(await get('/markets'));
    assert.ok(en.length >= 10);
    assert.ok(en.every((m: { custom: boolean }) => !m.custom));
    const names = (list: { name: Record<string, string> }[], lang: string) =>
      list.map((m) => m.name[lang] ?? m.name.en);
    const es = expectStatus(await get('/markets', { headers: { 'x-cvmaker-lang': 'es' } }));
    assert.deepEqual(
      names(es, 'es'),
      [...names(es, 'es')].sort((a, b) => a.localeCompare(b, 'es')),
    );
  });

  it("adds a country of the person's own, stored in the data folder", async () => {
    const chile = {
      name: { es: 'Chile' },
      place: 'Chile',
      country: 'CL',
      currency: 'CLP',
      paper: 'Letter',
      sites: [{ name: 'Laborum', url: 'https://www.laborum.cl' }],
    };
    const saved = expectStatus(await put('/markets/cl', chile));
    assert.equal(saved.id, 'cl');
    assert.ok(existsSync(path.join(dataDir, 'markets', 'cl.json')));
    const listed = expectStatus(await get('/markets')).find((m: { id: string }) => m.id === 'cl');
    assert.equal(listed.custom, true);
    assert.equal(listed.sites[0].kind, 'general');
  });

  it('rejects invalid markets', async () => {
    assert.equal((await put('/markets/Bad%20Id', { name: 'X' })).status, 400);
    assert.equal((await put('/markets/xx', { name: 'X', currency: 'dollars' })).status, 400);
    assert.equal(
      (await put('/markets/xx', { name: 'X', sites: [{ name: 'Evil', url: 'javascript:alert(1)' }] })).status,
      400,
    );
  });

  it("adding a site to a bundled market creates the person's own copy, which can be restored", async () => {
    const cr = expectStatus(await get('/markets')).find((m: { id: string }) => m.id === 'cr');
    const { custom: _, ...market } = cr;
    expectStatus(
      await put('/markets/cr', {
        ...market,
        sites: [...market.sites, { name: 'My local board', url: 'https://jobs.example.cr' }],
      }),
    );
    const changed = expectStatus(await get('/markets')).find((m: { id: string }) => m.id === 'cr');
    assert.equal(changed.custom, true);
    assert.equal(changed.sites.at(-1).name, 'My local board');
    expectStatus(await del('/markets/cr'));
    const restored = expectStatus(await get('/markets')).find((m: { id: string }) => m.id === 'cr');
    assert.equal(restored.custom, false);
    assert.equal(restored.sites.length, cr.sites.length);
  });

  it('only custom markets can be deleted', async () => {
    assert.equal((await del('/markets/us')).status, 404);
  });

  it('a person can look for work in a custom market; prompts and CV defaults use it', async () => {
    const id = await createSamplePerson({ name: 'Ana', uiLanguage: 'es', markets: ['cl'] }, profile);
    const job = expectStatus(await post(`/people/${id}/jobs`, { text: posting, company: 'Zeta' })).id;
    const { prompt } = expectStatus(await post(`/people/${id}/jobs/${job}/task/job`));
    assert.ok(prompt.includes('The person is looking for work in: Chile'));
    assert.ok(prompt.includes('Write explanations and questions in Spanish'));
    const { cv } = expectStatus(await post(`/people/${id}/cv-create`, { language: 'es' }));
    assert.equal(cv.paper, 'Letter');
    assert.equal(cv.sections.find((s: { key: string }) => s.key === 'experience').title, 'Experiencia');
  });

  it('old profiles with a single "market" keep working, and new ones without markets default to remote', async () => {
    const legacy = await createSamplePerson({ name: 'Legacy', market: 'cr' }, profile);
    assert.deepEqual(expectStatus(await get(`/people/${legacy}`)).config.markets, ['cr']);
    const fresh = await createSamplePerson({ name: 'Fresh' }, profile);
    assert.deepEqual(expectStatus(await get(`/people/${fresh}`)).config.markets, ['remote']);
  });
});

describe('server messages follow the request language', () => {
  it('answers errors in the language the app sends, or Accept-Language, or English', async () => {
    const es = await call('GET', '/people/nobody', undefined, { headers: { 'x-cvmaker-lang': 'es' } });
    assert.deepEqual(es.body, { error: 'La persona no existe', code: 'errors.personNotFound' });
    const accept = await call('GET', '/people/nobody', undefined, {
      headers: { 'accept-language': 'es-MX,es;q=0.9' },
    });
    assert.equal(accept.body.error, 'La persona no existe');
    const unknown = await call('GET', '/people/nobody', undefined, { headers: { 'x-cvmaker-lang': 'xx' } });
    assert.equal(unknown.body.error, 'Person not found');
  });
});

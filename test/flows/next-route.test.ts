/** The Next.js route file must exist and forward every method to the API handler. */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { useTempData } from '../helpers/api.ts';

useTempData();
const route = await import('../../src/app/api/[...path]/route.ts');

it('the Next.js catch-all route forwards GET, POST, PUT and DELETE to the API', async () => {
  for (const method of ['GET', 'POST', 'PUT', 'DELETE'] as const)
    assert.equal(typeof route[method], 'function', method);
  const req = new Request('http://localhost:4310/api/people', { headers: { host: 'localhost:4310' } });
  const res = await route.GET(req, { params: Promise.resolve({ path: ['people'] }) });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

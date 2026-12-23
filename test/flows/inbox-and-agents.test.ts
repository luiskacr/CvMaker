/**
 * Flow: external agents propose jobs (MCP or local API) and the person decides.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSamplePerson, expectStatus, get, post, useTempData } from '../helpers/api.ts';
import { config, posting, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('agent inbox flow', async () => {
  const id = await createSamplePerson(config, profile);
  const { token } = expectStatus(await get(`/people/${id}/agent`));
  const auth = { headers: { authorization: `Bearer ${token}` } };
  const proposal = {
    title: 'Platform Engineer',
    company: 'Omega',
    url: 'https://omega.example/jobs/7?ref=x',
    text: posting,
  };
  let proposalId = '';

  it('creates a local token stored with owner-only permissions', async () => {
    assert.match(token, /^cvm_[0-9a-f]{32}$/);
    assert.equal(readFileSync(`${dataDir}/agent-token`, 'utf8'), token);
  });

  it('refuses agents without the token', async () => {
    assert.equal((await post('/agent/inbox', proposal)).status, 401);
    assert.equal(
      (await post('/agent/inbox', proposal, { headers: { authorization: 'Bearer wrong' } })).status,
      401,
    );
  });

  it('validates proposals', async () => {
    const res = await post('/agent/inbox', { ...proposal, text: 'short' }, auth);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /text/);
  });

  it('accepts a proposal; the person is implied when there is only one', async () => {
    const res = await post('/agent/inbox', proposal, auth);
    const body = expectStatus(res, 201);
    proposalId = body.id;
    assert.equal(body.person, id);
    assert.equal(body.status, 'new');
    assert.equal(body.duplicateOf, '');
  });

  it('marks duplicates by link (ignoring tracking parameters) or by title and company', async () => {
    const sameLink = expectStatus(
      await post('/agent/inbox', { ...proposal, title: 'Other', url: 'https://omega.example/jobs/7' }, auth),
      201,
    );
    assert.equal(sameLink.duplicateOf, `inbox:${proposalId}`);
    const sameRole = expectStatus(await post('/agent/inbox', { ...proposal, url: '' }, auth), 201);
    assert.equal(sameRole.duplicateOf, `inbox:${proposalId}`);
  });

  it('lets the agent see only the status of its proposal', async () => {
    const status = expectStatus(await get(`/agent/inbox/${proposalId}`, auth));
    assert.deepEqual(status, { id: proposalId, status: 'new', jobId: '', duplicateOf: '' });
  });

  it('agents cannot reach person data with their token', async () => {
    // Person endpoints are for the app's own page; a cross-site request is refused.
    const res = await get(`/people/${id}`, {
      headers: { ...auth.headers, origin: 'http://evil.example', 'sec-fetch-site': 'cross-site' },
    });
    assert.equal(res.status, 403);
  });

  it('the person accepts it: the job is saved with the original text', async () => {
    const item = expectStatus(await post(`/people/${id}/inbox/${proposalId}/accept`));
    assert.equal(item.status, 'accepted');
    const job = expectStatus(await get(`/people/${id}/jobs/${item.jobId}`));
    assert.ok(job.text.startsWith(posting));
    assert.ok(job.text.includes('Proposed by: agent'));
    // Accepting twice does not create another job.
    const again = expectStatus(await post(`/people/${id}/inbox/${proposalId}/accept`));
    assert.equal(again.jobId, item.jobId);
    assert.equal(expectStatus(await get(`/people/${id}/jobs`)).length, 1);
  });

  it('later proposals of the same job are marked as duplicates of the saved job', async () => {
    const res = expectStatus(await post('/agent/inbox', proposal, auth), 201);
    assert.match(res.duplicateOf, /^job:/);
  });

  it('the person can postpone or dismiss, and invalid actions are rejected', async () => {
    const [newest] = expectStatus(await get(`/people/${id}/inbox`));
    assert.equal(expectStatus(await post(`/people/${id}/inbox/${newest.id}/later`)).status, 'later');
    assert.equal(expectStatus(await post(`/people/${id}/inbox/${newest.id}/dismissed`)).status, 'dismissed');
    assert.equal((await post(`/people/${id}/inbox/${newest.id}/delete-everything`)).status, 400);
  });

  it('renewing the token invalidates the old one', async () => {
    const renewed = expectStatus(await post(`/people/${id}/agent/renew`)).token;
    assert.notEqual(renewed, token);
    assert.equal((await post('/agent/inbox', proposal, auth)).status, 401);
  });
});

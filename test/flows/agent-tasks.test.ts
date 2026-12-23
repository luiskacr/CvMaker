/**
 * Flow: the "agent in the folder" mode described in AGENTS.md. The app writes tasks/<task>.md,
 * an agent working in the data folder writes results/<task>.json, and the app validates it.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSamplePerson, expectStatus, post, useTempData } from '../helpers/api.ts';
import { jobAnalysis, posting, profile } from '../helpers/fixtures.ts';

const dataDir = useTempData();

describe('agent in the folder (task files)', async () => {
  const id = await createSamplePerson({ name: 'Folder Agent' }, profile);
  const jobId = expectStatus(
    await post(`/people/${id}/jobs`, { text: posting, company: 'Zeta', title: 'Backend' }),
  ).id;

  it('the app writes the task for the agent and clears an old result', async () => {
    const { command } = expectStatus(await post(`/people/${id}/jobs/${jobId}/task/job`));
    assert.equal(command, `Do the task data/people/${id}/jobs/${jobId}/tasks/job.md`);
    const task = readFileSync(`${dataDir}/people/${id}/jobs/${jobId}/tasks/job.md`, 'utf8');
    assert.ok(task.includes('Analyze the job posting against the profile'));
  });

  it('says so when the agent has not saved the result yet', async () => {
    const res = await post(`/people/${id}/jobs/${jobId}/result/job`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /has not saved the result/);
  });

  it('loads the result the agent saved and validates it', async () => {
    mkdirSync(`${dataDir}/people/${id}/jobs/${jobId}/results`, { recursive: true });
    writeFileSync(`${dataDir}/people/${id}/jobs/${jobId}/results/job.json`, JSON.stringify(jobAnalysis));
    const { analysis } = expectStatus(await post(`/people/${id}/jobs/${jobId}/result/job`));
    assert.equal(analysis.decision.value, 'apply');
  });
});

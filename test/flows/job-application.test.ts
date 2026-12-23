/**
 * Flow: the CRM core. Save a job → analyze it (pasted AI answer) → tailor the CV → log the application
 * → schedule an interview → an email advances it → another closes it → metrics and calendar reflect it.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createSamplePerson, del, expectStatus, get, post, put, useTempData } from '../helpers/api.ts';
import { config, jobAnalysis, posting, profile } from '../helpers/fixtures.ts';
import { text, texts } from '../helpers/i18n.ts';

const dataDir = useTempData();

describe('job application flow', async () => {
  const id = await createSamplePerson(config, profile);
  let job = '';

  it('rejects a posting that is too short or has a bad link', async () => {
    assert.equal((await post(`/people/${id}/jobs`, { text: 'Backend dev' })).status, 400);
    assert.equal((await post(`/people/${id}/jobs`, { text: posting, url: 'ftp://x' })).status, 400);
  });

  it('saves a job with its original text', async () => {
    job = expectStatus(
      await post(`/people/${id}/jobs`, { text: posting, url: 'https://jobs.example.com/1' }),
    ).id;
    assert.match(job, /^\d{4}-\d{2}-job$/);
    const record = expectStatus(await get(`/people/${id}/jobs/${job}`));
    assert.equal(record.text, posting);
    assert.equal(record.application, null);
    assert.equal(record.base, undefined, 'the absolute folder path is never sent to the page');
  });

  it('lists the job as saved, not applied', async () => {
    const [row] = expectStatus(await get(`/people/${id}/jobs`));
    assert.equal(row.stage, 'saved');
    assert.equal(row.hasCv, false);
  });

  it('job tasks only exist inside a job, person tasks only on the person', async () => {
    assert.equal((await post(`/people/${id}/task/job`)).status, 404);
    assert.equal((await post(`/people/${id}/jobs/${job}/task/career`)).status, 404);
  });

  it('asks to analyze the job before tailoring', async () => {
    expectStatus(await post(`/people/${id}/jobs/${job}/cv-create`, {}));
    const res = await post(`/people/${id}/jobs/${job}/task/tailor`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Analyze the job first/);
  });

  it('stores the analysis, numbers requirements and flags claims without evidence', async () => {
    const { analysis, issues } = expectStatus(
      await post(`/people/${id}/jobs/${job}/result/job`, { text: JSON.stringify(jobAnalysis) }),
    );
    assert.deepEqual(
      analysis.requirements.map((r: { id: string }) => r.id),
      ['r1', 'r2', 'r3'],
    );
    assert.equal(issues.length, 1);
    assert.match(text(issues[0]), /"AWS"/);
    // Title and company were empty, so they come from the analysis.
    const record = expectStatus(await get(`/people/${id}/jobs/${job}`));
    assert.equal(record.meta.company, 'Zeta');
  });

  it('tailoring sends the CV texts, the requirements and the target language as data', async () => {
    const { prompt } = expectStatus(await post(`/people/${id}/jobs/${job}/task/tailor`));
    assert.ok(prompt.includes('"targetLanguage": "en"'));
    assert.ok(prompt.includes('<data name="job analysis">'));
    assert.ok(!prompt.includes('ana@example.com'), 'contact details are not sent');
  });

  it('warns about tailoring suggestions with invented numbers', async () => {
    const record = expectStatus(await get(`/people/${id}/jobs/${job}`));
    const entry = record.cv.sections.find((s: { key: string }) => s.key === 'experience').entries[0];
    const bullet = entry.bullets[0];
    const suggestions = {
      suggestions: [
        {
          path: `s.experience.e.${entry.id}.b.${bullet.id}`,
          original: bullet.text,
          proposed: 'Cut wait time by 95%',
          reason: 'Impact',
          evidence: [bullet.id],
          requirements: ['r1'],
        },
      ],
      notes: [],
    };
    const result = expectStatus(
      await post(`/people/${id}/jobs/${job}/result/tailor`, { text: JSON.stringify(suggestions) }),
    );
    assert.deepEqual(texts(result.suggestions[0].warnings), ['Unsupported numbers: 95']);
  });

  it('logs the application and shows it as applied', async () => {
    const application = {
      appliedAt: '2026-12-01T10:00',
      channel: 'LinkedIn',
      steps: [
        { id: 's1', name: 'Applied', category: 'applied', doneAt: '2026-12-01' },
        { id: 's2', name: 'HR interview', category: 'in_process' },
        { id: 's3', name: 'Offer', category: 'offer' },
      ],
      events: [{ id: 'e1', at: '2026-12-01T10:00:00.000Z', type: 'applied', text: 'Via portal' }],
    };
    expectStatus(await put(`/people/${id}/jobs/${job}/application`, application));
    const [row] = expectStatus(await get(`/people/${id}/jobs`));
    assert.equal(row.stage, 'applied');
    assert.equal(row.step, 'Applied');
  });

  it('schedules an interview on the calendar and exports it as .ics', async () => {
    expectStatus(
      await post(`/people/${id}/calendar`, {
        jobId: job,
        kind: 'interview',
        at: '2026-12-15T14:30',
        text: 'HR call',
      }),
    );
    const events = expectStatus(await get(`/people/${id}/calendar`));
    const interview = events.find((e: { kind: string }) => e.kind === 'interview');
    assert.equal(interview.title, 'HR call');
    assert.equal(interview.date, '2026-12-15');
    const ics = await get(`/people/${id}/calendar/cvmaker.ics`);
    assert.ok(String(ics.body).includes('SUMMARY:HR call'));
  });

  it('an email the person confirms advances the application', async () => {
    expectStatus(
      await post(`/people/${id}/mail-apply`, {
        jobId: job,
        summary: 'Invitation to HR interview',
        action: 'advance',
      }),
    );
    const record = expectStatus(await get(`/people/${id}/jobs/${job}`));
    assert.equal(record.application.current, 1);
    assert.deepEqual(
      record.application.events.slice(-2).map((e: { type: string }) => e.type),
      ['email_in', 'step'],
    );
  });

  it('metrics count the reply', async () => {
    const m = expectStatus(await get(`/people/${id}/metrics`));
    assert.deepEqual(
      m.funnel.map((f: { value: number }) => f.value),
      [1, 1, 1, 1, 0],
    );
    assert.deepEqual(m.channels, [{ channel: 'LinkedIn', applied: 1, responded: 1 }]);
  });

  it('a rejection email closes the application with its reason', async () => {
    expectStatus(
      await post(`/people/${id}/mail-apply`, {
        jobId: job,
        summary: 'We moved on with other candidates',
        action: 'close',
        reason: 'rejected',
      }),
    );
    const [row] = expectStatus(await get(`/people/${id}/jobs`));
    assert.equal(row.stage, 'closed');
    assert.equal(row.closed, 'rejected');
    const m = expectStatus(await get(`/people/${id}/metrics`));
    assert.deepEqual(m.reasons, [{ reason: 'rejected', count: 1 }]);
  });

  it('an unknown close reason falls back to "rejected" and a closed job does not change', async () => {
    expectStatus(
      await post(`/people/${id}/mail-apply`, {
        jobId: job,
        summary: 'x',
        action: 'close',
        reason: 'nonsense',
      }),
    );
    const record = expectStatus(await get(`/people/${id}/jobs/${job}`));
    assert.equal(record.application.closed.reason, 'rejected');
  });

  it('deleting a job moves it to the trash', async () => {
    expectStatus(await del(`/people/${id}/jobs/${job}`));
    assert.equal((await get(`/people/${id}/jobs/${job}`)).status, 404);
    assert.deepEqual(expectStatus(await get(`/people/${id}/jobs`)), []);
    const trash = readdirSync(`${dataDir}/people/${id}/trash`);
    assert.equal(trash.length, 1);
    assert.ok(existsSync(`${dataDir}/people/${id}/trash/${trash[0]}/job.md`));
  });
});

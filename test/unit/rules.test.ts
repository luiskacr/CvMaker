/** Business rules that do not touch the disk: applications, pipelines, metrics, salary, parsing, routing. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { isTask, parseResult } from '../../src/core/ai-tasks.ts';
import { translator } from '../../src/core/i18n.ts';
import { advance, applyEmail, close } from '../../src/core/application.ts';
import { metrics, type JobSummary } from '../../src/core/metrics.ts';
import { mergeSteps, stepsFrom } from '../../src/core/pipeline.ts';
import { comparable, unknownNumbers } from '../../src/core/salary.ts';
import { Application, Salary, stage } from '../../src/core/schema.ts';
import { extractAnswer } from '../../src/server/ai/providers/process.ts';
import { cleanSubtitles, readUpload } from '../../src/server/documents/upload.ts';
import { Router } from '../../src/server/http/router.ts';
import { toIcs } from '../../src/server/services/calendar.ts';
import { checkUrl } from '../../src/server/services/job-fetcher.ts';

const steps = [
  { id: 'a', name: 'Applied', category: 'applied', doneAt: '' },
  { id: 'b', name: 'HR', category: 'in_process', doneAt: '' },
  { id: 'c', name: 'Technical', category: 'in_process', doneAt: '' },
  { id: 'd', name: 'Offer', category: 'offer', doneAt: '' },
] as const;
const applied = Application.parse({ appliedAt: '2026-12-01T10:00:00Z', channel: 'LinkedIn', steps });

describe('applications', () => {
  it('stage: saved until it is sent, then the category of the current step', () => {
    assert.equal(stage(null), 'saved');
    assert.equal(stage(Application.parse({ steps })), 'saved');
    assert.equal(stage(applied), 'applied');
    assert.equal(stage({ ...applied, current: 1 }), 'in_process');
    assert.equal(stage({ ...applied, current: 3 }), 'offer');
    assert.equal(stage(close(applied, 'rejected', '')), 'closed');
  });

  it('advance and close record events and never change a closed application', () => {
    const next = advance(applied, '2026-12-03T00:00:00Z');
    assert.equal(next.current, 1);
    assert.equal(next.steps[1].doneAt, '2026-12-03T00:00:00Z');
    assert.equal(next.events.at(-1)?.type, 'step');
    const closed = close(next, 'withdrawn', 'Found another job');
    assert.deepEqual(closed.closed?.reason, 'withdrawn');
    assert.equal(advance(closed), closed);
    assert.equal(close(closed, 'rejected', 'x'), closed);
  });

  it('applying an email always logs it', () => {
    const next = applyEmail(applied, { summary: 'Thanks for applying', action: 'none' });
    assert.equal(next.events.at(-1)?.type, 'email_in');
    assert.equal(next.current, 0);
  });

  it('merging a proposed process keeps what already happened and skips duplicates', () => {
    const current = [
      { id: 'a', name: 'Applied', category: 'applied' as const, doneAt: '2026-12-01' },
      { id: 'b', name: 'HR interview', category: 'in_process' as const, doneAt: '2026-12-05' },
      { id: 'c', name: 'Offer', category: 'offer' as const, doneAt: '' },
    ];
    const out = mergeSteps(current, 1, [
      { name: 'Applied', category: 'applied' },
      { name: 'HR  interview', category: 'in_process' },
      { name: 'Technical test', category: 'in_process' },
      { name: 'Offer', category: 'offer' },
    ]);
    assert.deepEqual(
      out.map((s) => s.name),
      ['Applied', 'HR interview', 'Technical test', 'Offer'],
    );
    assert.equal(out[1].doneAt, '2026-12-05');
  });

  it('pipeline templates are named in the UI language', () => {
    assert.deepEqual(
      stepsFrom('callcenter', translator('en')).map((s) => s.name),
      ['Applied', 'Language test', 'Interview', 'Offer'],
    );
    assert.equal(stepsFrom('unknown-template', translator('es'))[0].name, 'Enviada');
  });
});

describe('metrics', () => {
  const job = (id: string, app: unknown): JobSummary => ({
    id,
    meta: { title: 'X', company: 'Y', url: '', created: '' },
    app: app ? Application.parse(app) : null,
    analysis: null,
    interview: null,
  });
  const result = metrics(
    [
      job('saved', null),
      job('a', {
        appliedAt: '2026-12-01T10:00:00Z',
        channel: 'LinkedIn',
        steps,
        events: [
          { id: '1', at: '2026-12-03T10:00:00Z', type: 'email_in', text: 'Hi' },
          { id: '2', at: '2026-12-05T10:00:00Z', type: 'interview', text: 'HR' },
        ],
      }),
      job('b', {
        appliedAt: '2026-12-01T10:00:00Z',
        channel: 'LinkedIn',
        steps,
        closed: { reason: 'rejected', at: '2026-12-02T10:00:00Z', note: '' },
        events: [{ id: '3', at: '2026-12-02T10:00:00Z', type: 'closed', text: 'No' }],
      }),
      job('c', { appliedAt: '2026-12-01T10:00:00Z', channel: 'Referral', steps }),
      job('d', {
        appliedAt: '2026-12-01T10:00:00Z',
        channel: 'Referral',
        steps,
        closed: { reason: 'no_response', at: '2026-12-20T10:00:00Z', note: '' },
        events: [{ id: '4', at: '2026-12-20T10:00:00Z', type: 'closed', text: 'Silence' }],
      }),
    ],
    new Date('2026-12-22T12:00:00Z'),
  );

  it('funnel, channels, reasons and median days to first reply', () => {
    assert.deepEqual(
      result.funnel.map((f) => f.value),
      [5, 4, 2, 1, 0],
    );
    assert.deepEqual(result.channels, [
      { channel: 'LinkedIn', applied: 2, responded: 2 },
      { channel: 'Referral', applied: 2, responded: 0 },
    ]);
    assert.deepEqual(result.reasons, [
      { reason: 'rejected', count: 1 },
      { reason: 'no_response', count: 1 },
    ]);
    assert.equal(result.responseDays, 1.5);
  });

  it('closing for "no response" is not a reply', () => {
    assert.equal(result.channels.find((c) => c.channel === 'Referral')?.responded, 0);
  });

  it('counts applications per week for the last 12 weeks', () => {
    assert.equal(result.weeks.length, 12);
    assert.equal(
      result.weeks.reduce((sum, w) => sum + w.count, 0),
      4,
    );
  });
});

describe('salary', () => {
  const salary = Salary.parse({
    currency: 'CRC',
    period: 'month',
    basis: 'gross',
    minimum: 1800000,
    target: 2300000,
    references: [
      {
        id: 'a',
        source: 'X',
        low: 24000000,
        high: 36000000,
        currency: 'CRC',
        period: 'year',
        basis: 'gross',
      },
      { id: 'b', source: 'Y', low: 5000, high: 7000, currency: 'USD', period: 'month', basis: 'gross' },
    ],
  });

  it('only compares references in the same currency and basis, converted to the same period', () => {
    assert.deepEqual(comparable(salary.references[0], salary), { low: 2000000, high: 3000000 });
    assert.equal(comparable(salary.references[1], salary), null);
  });

  it("finds numbers that do not come from the person's data, in any number format", () => {
    assert.deepEqual(unknownNumbers('Minimum ₡1.800.000, target 2,300,000; yearly 27.600.000.', salary), []);
    assert.deepEqual(unknownNumbers('The market pays ₡3.500.000.', salary), [3500000]);
  });
});

describe('AI answers', () => {
  it('reads JSON wrapped in prose or code fences and rejects broken JSON', () => {
    assert.deepEqual(parseResult('cv', 'Done:\n```json\n{"suggestions":[]}\n```'), {
      suggestions: [],
      notes: [],
    });
    assert.throws(() => parseResult('cv', 'no json here'), /has no JSON/);
    assert.throws(() => parseResult('cv', '{"suggestions": [}'), /incomplete or broken/);
    assert.throws(() => parseResult('cv', '{"notes": []}'), /Unexpected answer format: suggestions/);
  });

  it('job tasks only run inside a job', () => {
    assert.ok(isTask('job', true) && isTask('tailor', true) && isTask('debrief', true));
    assert.ok(!isTask('job', false) && !isTask('career', true) && !isTask('constructor', false));
  });

  it('reads errors inside an AI answer like errors on stderr (sign in, limits)', () => {
    const answer = (result: string) => JSON.stringify({ type: 'result', is_error: true, result });
    assert.throws(
      () => extractAnswer(answer('Not logged in · Please run /login'), 'claude'),
      /Sign in to Claude Code/,
    );
    assert.throws(() => extractAnswer(answer('Usage limit reached'), 'claude'), /usage limit/);
  });

  it('extracts the answer from each CLI output format and surfaces errors', () => {
    assert.equal(
      extractAnswer(
        JSON.stringify({
          type: 'result',
          is_error: false,
          result: '{"ok":true}',
          structured_output: { ok: true },
        }),
      ),
      '{"ok":true}',
    );
    assert.equal(
      extractAnswer(JSON.stringify({ response: '```json\n{"ok":true}\n```' })),
      '```json\n{"ok":true}\n```',
    );
    assert.equal(
      extractAnswer('{"event":"init"}\n{"status":"SUCCESS","structured_output":{"ok":true}}\n'),
      '{"ok":true}',
    );
    assert.equal(extractAnswer('Here: {"ok":true}'), 'Here: {"ok":true}');
    assert.throws(
      () => extractAnswer(JSON.stringify({ is_error: true, result: 'Not logged in' })),
      /Not logged in/,
    );
  });
});

describe('uploads', () => {
  it('the LinkedIn export only reads profile files, never messages or connections', async () => {
    const zip = zipSync({
      'a/Profile.csv': strToU8('First Name,Headline\nAna,Software Engineer'),
      'messages.csv': strToU8('SECRET'),
      'Connections.csv': strToU8('SECRET'),
    });
    const text = await readUpload('export.zip', zip);
    assert.ok(text.includes('Software Engineer') && !text.includes('SECRET'));
  });

  it('rejects unknown file types and files without text', async () => {
    await assert.rejects(readUpload('x.exe', new Uint8Array(10)), /Use PDF, DOCX/);
    await assert.rejects(readUpload('x.txt', strToU8('hi')), /No text found/);
  });

  it('cleans subtitles down to what was said', () => {
    const vtt =
      'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\nInterviewer: Tell me about you.\n\n2\n00:00:04.000 --> 00:00:06.000\nAna: Sure.';
    assert.equal(cleanSubtitles(vtt), 'Interviewer: Tell me about you.\n\nAna: Sure.');
  });
});

describe('job links', () => {
  it('only reads public http(s) pages and never sites that forbid it', () => {
    assert.equal(checkUrl('https://boards.greenhouse.io/acme/jobs/1').hostname, 'boards.greenhouse.io');
    for (const bad of [
      'ftp://x.com',
      'http://localhost:4310/api',
      'http://192.168.1.1',
      'http://10.0.0.5',
      'http://printer.local',
    ]) {
      assert.throws(() => checkUrl(bad), /http|Local/, bad);
    }
    assert.throws(() => checkUrl('https://www.linkedin.com/jobs/view/1'), /Copy and paste/);
  });
});

describe('calendar export', () => {
  it('produces a valid .ics with escaped text and all-day events', () => {
    const out = toIcs([
      {
        id: 'i-1',
        date: '2026-12-15',
        time: '14:30',
        kind: 'interview',
        title: 'Technical interview, with panel; 2 people',
        detail: 'Tech Lead · Delta',
        jobId: 'j',
        company: 'Delta',
      },
      {
        id: 'n-1',
        date: '2026-12-31',
        time: '',
        kind: 'next',
        title: 'Wait for answer',
        detail: '',
        jobId: 'j',
        company: 'Delta',
      },
    ]);
    assert.ok(out.startsWith('BEGIN:VCALENDAR\r\n') && out.endsWith('END:VCALENDAR\r\n'));
    assert.ok(out.includes('DTSTART:20261215T143000'));
    assert.ok(out.includes('DTSTART;VALUE=DATE:20261231') && out.includes('DTEND;VALUE=DATE:20270101'));
    assert.ok(out.includes('SUMMARY:Technical interview\\, with panel\\; 2 people'));
  });
});

describe('router', () => {
  const router = new Router();
  const handler = () => new Response('ok');
  router.get('/people/:id/jobs/:job', handler).post('/people/:id/jobs', handler);

  it('matches method and segments and extracts params', () => {
    assert.deepEqual(router.match('GET', ['people', 'ana', 'jobs', 'j1'])?.params, { id: 'ana', job: 'j1' });
    assert.equal(router.match('POST', ['people', 'ana', 'jobs', 'j1']), null);
    assert.equal(router.match('GET', ['people', 'ana']), null);
  });
});

/**
 * Job repository. Each job is a folder under people/<person>/jobs/<job>/:
 *   job.md            original posting text (never rewritten)
 *   job.yml           title, company, link, created
 *   analysis.json     fit analysis          cv.json        tailored CV
 *   messages.json     application texts     application.json  CRM record
 *   interview.json    preparation and debriefs
 *   exports/  tasks/  results/  transcripts/
 */
import path from 'node:path';
import { stage, Application, Cv, Interview, JobMeta, JobResult, MessagesResult } from '../../core/schema.ts';
import type { JobSummary } from '../../core/metrics.ts';
import { NotFoundError, UserError } from '../errors.ts';
import {
  createUniqueDir,
  listFiles,
  personPath,
  readData,
  readOptional,
  readText,
  SAFE_ID,
  slug,
  writeData,
} from './store.ts';

export const jobPath = (person: string, job: string, ...rest: string[]) => {
  if (!SAFE_ID.test(job)) throw new UserError('errors.invalidJob');
  return personPath(person, 'jobs', job, ...rest);
};

export async function listJobIds(person: string): Promise<string[]> {
  return (await listFiles(personPath(person, 'jobs'))).filter((x) => SAFE_ID.test(x));
}

export const readJobMeta = (person: string, job: string) =>
  readOptional(jobPath(person, job, 'job.yml'), JobMeta);

/** Everything stored for a job. Throws NotFoundError if the folder has no job.yml. */
export async function loadJob(person: string, job: string) {
  const base = jobPath(person, job);
  const meta = await readData(path.join(base, 'job.yml'));
  if (!meta) throw new NotFoundError('errors.jobNotFound');
  const file = (name: string) => path.join(base, name);
  return {
    id: job,
    base,
    meta: JobMeta.parse(meta),
    text: (await readText(file('job.md'))) ?? '',
    analysis: await readStrict(file('analysis.json'), JobResult),
    cv: await readStrict(file('cv.json'), Cv),
    messages: await readStrict(file('messages.json'), MessagesResult),
    application: await readStrict(file('application.json'), Application),
    interview: await readStrict(file('interview.json'), Interview),
    exports: await listFiles(file('exports')),
  };
}
export type JobRecord = Awaited<ReturnType<typeof loadJob>>;

/** Like readOptional, but a file that exists and is invalid is an error (it would be silently lost otherwise). */
async function readStrict<T>(file: string, schema: { parse: (v: unknown) => T }): Promise<T | null> {
  const raw = await readData(file);
  return raw === null ? null : schema.parse(raw);
}

/** Light version of every job, for metrics and AI summaries. Incomplete folders are skipped. */
export async function loadJobSummaries(person: string): Promise<JobSummary[]> {
  const out: JobSummary[] = [];
  for (const id of await listJobIds(person)) {
    const meta = await readJobMeta(person, id);
    if (!meta) continue;
    const file = (name: string) => jobPath(person, id, name);
    out.push({
      id,
      meta,
      app: await readOptional(file('application.json'), Application),
      analysis: await readOptional(file('analysis.json'), JobResult),
      interview: await readOptional(file('interview.json'), Interview),
    });
  }
  return out;
}

/** Saves a new job with its original text. The folder name is `<yyyy-mm>-<company or title>`. */
export async function createJob(
  person: string,
  input: { title: string; company: string; url: string; text: string },
) {
  const meta = JobMeta.parse({ ...input, created: new Date().toISOString() });
  const base = `${meta.created.slice(0, 7)}-${slug(meta.company || meta.title, 30) || 'job'}`;
  const id = await createUniqueDir(personPath(person, 'jobs'), base);
  await writeData(jobPath(person, id, 'job.md'), input.text);
  await writeData(jobPath(person, id, 'job.yml'), meta);
  return id;
}

/** One row of the jobs list. */
export function jobRow(job: JobRecord) {
  const essentials = job.analysis?.requirements.filter((r) => r.kind === 'essential') ?? [];
  const a = job.application;
  const count = (status: string) => essentials.filter((r) => r.status === status).length;
  return {
    id: job.id,
    ...job.meta,
    decision: job.analysis?.decision.value ?? null,
    hasCv: !!job.cv,
    count: {
      meets: count('meets'),
      partial: count('partial'),
      missing: count('missing'),
      unknown: count('unknown'),
    },
    stage: stage(a),
    step: a?.steps[a.current]?.name ?? '',
    next: a?.next ?? { text: '', date: '' },
    appliedAt: a?.appliedAt ?? '',
    lastAt: a?.events.at(-1)?.at ?? job.meta.created,
    closed: a?.closed?.reason ?? '',
  };
}
export type JobRow = ReturnType<typeof jobRow>;

/** All job rows, newest first. Broken folders are skipped so one bad file does not hide the list. */
export async function listJobRows(person: string): Promise<JobRow[]> {
  const rows: JobRow[] = [];
  for (const id of await listJobIds(person)) {
    try {
      rows.push(jobRow(await loadJob(person, id)));
    } catch {
      // Incomplete or damaged folder: skipped.
    }
  }
  return rows.sort((a, b) => b.created.localeCompare(a.created));
}

/** Normalizes a link so the same posting with different tracking parameters compares equal. */
export const normalizeUrl = (url: string) => url.replace(/[?#].*$/, '').replace(/\/$/, '');

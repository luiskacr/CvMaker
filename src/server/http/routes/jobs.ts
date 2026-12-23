/** Job endpoints: the CRM record of each job, plus the shared document endpoints for its tailored CV. */
import path from 'node:path';
import { evidence } from '../../../core/profile.ts';
import { Application, Cv, Interview, JobMeta } from '../../../core/schema.ts';
import { UserError } from '../../errors.ts';
import { jobIssues } from '../../ai/tasks.ts';
import { isDocId, readDoc } from '../../services/library.ts';
import { createJob, listJobRows, loadJob } from '../../storage/jobs.ts';
import { loadPerson } from '../../storage/people.ts';
import { moveToTrash, writeData } from '../../storage/store.ts';
import { createScopeCv, jobScope } from '../document-scope.ts';
import { json, ok, readJson, readJsonStrict } from '../respond.ts';
import type { RouteContext, Router } from '../router.ts';
import { registerDocumentRoutes } from './documents.ts';

const MIN_POSTING_LENGTH = 80;

export function registerJobRoutes(router: Router) {
  router.get('/people/:id/jobs', async ({ params: { id } }) => json(await listJobRows(id)));

  router.post('/people/:id/jobs', async ({ req, params: { id } }) => {
    await loadPerson(id);
    const body = await readJson(req);
    const text = String(body.text ?? '').trim();
    if (text.length < MIN_POSTING_LENGTH) throw new UserError('errors.pastePosting');
    const url = String(body.url ?? '').trim();
    if (url && !/^https?:\/\//.test(url)) throw new UserError('errors.linkHttps');
    return json({
      id: await createJob(id, {
        title: String(body.title ?? ''),
        company: String(body.company ?? ''),
        url,
        text,
      }),
    });
  });

  router.get('/people/:id/jobs/:job', async ({ params: { id, job } }) => {
    const data = await loadPerson(id);
    const record = await loadJob(id, job);
    const { base: _, ...rest } = record;
    return json({
      ...rest,
      issues: record.analysis ? jobIssues(record.analysis, evidence(data.profile)) : [],
    });
  });

  /** Nothing is really deleted: the folder goes to the person's trash. */
  router.delete('/people/:id/jobs/:job', async ({ params: { id, job } }) => {
    await moveToTrash(id, (await loadJob(id, job)).base);
    return ok();
  });

  router.put('/people/:id/jobs/:job/meta', async ({ req, params: { id, job } }) => {
    const record = await loadJob(id, job);
    const body = await readJson(req);
    await writeData(
      path.join(record.base, 'job.yml'),
      JobMeta.parse({ ...record.meta, title: body.title, company: body.company, url: body.url }),
    );
    return ok();
  });

  const putRecord = (name: 'application' | 'interview', schema: { parse: (v: unknown) => unknown }) =>
    router.put(`/people/:id/jobs/:job/${name}`, async ({ req, params: { id, job } }) => {
      const record = await loadJob(id, job);
      await writeData(path.join(record.base, `${name}.json`), schema.parse(await readJsonStrict(req)));
      return ok();
    });
  putRecord('application', Application);
  putRecord('interview', Interview);

  const scope = async ({ params }: RouteContext) =>
    jobScope(params.id, await loadPerson(params.id), await loadJob(params.id, params.job));

  /** The tailored CV starts from a library CV the person picks, or from the general CV. */
  router.post('/people/:id/jobs/:job/cv-create', async (ctx) => {
    const body = await readJson(ctx.req);
    const from = String(body.from ?? '');
    const library = isDocId(from) ? await readDoc(ctx.params.id, from).catch(() => null) : null;
    const fromLibrary = library?.meta.kind === 'cv' ? Cv.parse(library.doc) : null;
    return json({ cv: await createScopeCv(await scope(ctx), body, fromLibrary) });
  });
  registerDocumentRoutes(router, '/people/:id/jobs/:job', scope, { tasks: true });
}

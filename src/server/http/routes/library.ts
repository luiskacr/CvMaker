/** Document library endpoints: create, list, versions, branches; each document also gets the shared document endpoints. */
import { isLanguage, translator } from '../../../core/i18n.ts';
import { newLetter } from '../../../core/letter.ts';
import { buildCv } from '../../../core/profile.ts';
import { UserError } from '../../errors.ts';
import {
  commit,
  createDoc,
  isDocId,
  listDocs,
  listVersions,
  readDoc,
  readVersion,
  renameDoc,
  restore,
  trashDoc,
} from '../../services/library.ts';
import { loadJob } from '../../storage/jobs.ts';
import { loadPerson } from '../../storage/people.ts';
import { getMarket } from '../../services/markets.ts';
import { libraryScope } from '../document-scope.ts';
import { json, ok, readJson } from '../respond.ts';
import type { RouteContext, Router } from '../router.ts';
import { registerDocumentRoutes } from './documents.ts';

const docId = (ctx: RouteContext) => {
  if (!isDocId(ctx.params.doc)) throw new UserError('errors.invalidDocument');
  return ctx.params.doc;
};

export function registerLibraryRoutes(router: Router) {
  router.get('/people/:id/docs', async ({ params: { id } }) => json(await listDocs(id)));

  /**
   * New document. `from` decides the content: "profile" (default), "job:<id>" (its tailored CV or its
   * cover letter) or the id of another document (a branch of it).
   */
  router.post('/people/:id/docs', async ({ req, params: { id } }) => {
    const data = await loadPerson(id);
    const t = translator(data.config.uiLanguage);
    const body = await readJson(req);
    const kind = body.kind === 'letter' ? 'letter' : 'cv';
    const from = String(body.from ?? 'profile');
    const lang = isLanguage(body.language) ? body.language : data.config.cvLanguage;
    let content: unknown;
    let parent = '';
    let message = t('library.created');

    if (from.startsWith('job:')) {
      const job = await loadJob(id, from.slice(4));
      const jobName = job.meta.company || job.meta.title;
      if (kind === 'cv') {
        if (!job.cv) throw new UserError('errors.noTailoredCv');
        content = job.cv;
        message = t('library.fromTheCvTailoredFor', { jobName });
      } else {
        content = newLetter(data.profile, job.analysis?.language ?? lang, {
          recipient: job.meta.company,
          subject: job.meta.title,
          body: job.messages?.coverLetter ?? '',
        });
      }
    } else if (from !== 'profile' && isDocId(from)) {
      const source = await readDoc(id, from);
      if (kind !== source.meta.kind) throw new UserError('errors.letterFromCv');
      content = source.doc;
      parent = from;
      message = t('library.branchOf', { name: source.meta.name });
    } else if (kind === 'cv') {
      const market = getMarket(data.config.market);
      content = buildCv(data.profile, { language: lang, template: market.cvTemplate, paper: market.paper });
    } else {
      content = newLetter(data.profile, lang);
    }

    const job = from.startsWith('job:') ? from.slice(4) : '';
    return json({
      id: await createDoc(id, { name: String(body.name ?? ''), kind, doc: content, parent, job, message }),
    });
  });

  router.get('/people/:id/docs/:doc', async (ctx) => json(await readDoc(ctx.params.id, docId(ctx))));
  router.delete('/people/:id/docs/:doc', async (ctx) => {
    await trashDoc(ctx.params.id, docId(ctx));
    return ok();
  });
  router.put('/people/:id/docs/:doc/meta', async (ctx) => {
    await renameDoc(ctx.params.id, docId(ctx), String((await readJson(ctx.req)).name ?? ''));
    return ok();
  });
  router.get('/people/:id/docs/:doc/versions', async (ctx) =>
    json(await listVersions(ctx.params.id, docId(ctx))),
  );
  router.get('/people/:id/docs/:doc/versions/:version', async (ctx) =>
    json(await readVersion(ctx.params.id, docId(ctx), ctx.params.version)),
  );
  router.post('/people/:id/docs/:doc/commit', async (ctx) =>
    json({ id: await commit(ctx.params.id, docId(ctx), String((await readJson(ctx.req)).message ?? '')) }),
  );
  router.post('/people/:id/docs/:doc/restore', async (ctx) => {
    const { config } = await loadPerson(ctx.params.id);
    const version = String((await readJson(ctx.req)).version ?? '');
    return json(await restore(ctx.params.id, docId(ctx), version, translator(config.uiLanguage)));
  });

  const scope = async (ctx: RouteContext) =>
    libraryScope(ctx.params.id, await loadPerson(ctx.params.id), await readDoc(ctx.params.id, docId(ctx)));
  registerDocumentRoutes(router, '/people/:id/docs/:doc', scope, { tasks: true });
}

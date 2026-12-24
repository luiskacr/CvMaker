/**
 * Endpoints outside a person:
 *   /agent/inbox    API for external agents (token required): propose a job and check its status.
 *   /agent/tasks    API for chat apps and agents the person connected (token required): list the AI tasks the
 *                   person left for them, read one, send back its result (validated; reviewed in the app).
 *   /data/...       export and import of people's data.
 *   /markets        the catalog of countries/regions and their job sites (bundled plus custom).
 */
import { UserError } from '../../errors.ts';
import { exportZip, importZip, MAX_ZIP_BYTES } from '../../services/data-transfer.ts';
import { getTask, listPendingTasks, submitTaskResult } from '../../services/agent-tasks.ts';
import { checkAgentToken, propose, proposalStatus } from '../../services/inbox.ts';
import { checkForUpdate } from '../../services/updates.ts';
import { deleteCustomMarket, listMarkets, saveCustomMarket } from '../../services/markets.ts';
import { timestamp } from '../../storage/store.ts';
import { download, json, ok, readJsonStrict, requestLanguage } from '../respond.ts';
import { sameSecret, SESSION_COOKIE } from '../security.ts';
import type { Router } from '../router.ts';

const ZIP = 'application/zip';

export function registerSystemRoutes(router: Router) {
  router.post('/agent/inbox', async ({ req }) => {
    await checkAgentToken(req);
    return json(await propose(await readJsonStrict(req)), 201);
  });
  router.get('/agent/inbox/:proposal', async ({ req, params }) => {
    await checkAgentToken(req);
    return json(await proposalStatus(params.proposal));
  });

  router.get('/agent/tasks', async ({ req }) => {
    await checkAgentToken(req);
    return json(await listPendingTasks());
  });
  router.get('/agent/tasks/:task', async ({ req, params }) => {
    await checkAgentToken(req);
    return json(await getTask(params.task));
  });
  router.post('/agent/tasks/:task/result', async ({ req, params }) => {
    await checkAgentToken(req);
    const body = (await readJsonStrict(req)) as { result?: unknown; text?: unknown };
    return json(await submitTaskResult(params.task, body.result ?? body.text));
  });

  // Opens the app in a browser: the key given by the app (desktop menu or launcher) becomes the session cookie.
  router.get('/session', ({ url }) => {
    const key = process.env.CVMAKER_SESSION_KEY ?? '';
    const given = url.searchParams.get('key') ?? '';
    if (!key || !given || !sameSecret(given, key)) return new Response('Forbidden', { status: 403 });
    return new Response(null, {
      status: 302,
      headers: {
        location: '/',
        'set-cookie': `${SESSION_COOKIE}=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`,
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    });
  });

  router.get('/update', async ({ url }) => json(await checkForUpdate(url.searchParams.has('force'))));

  router.get('/markets', ({ req }) => json(listMarkets(requestLanguage(req))));
  router.put('/markets/:id', async ({ req, params }) =>
    json(await saveCustomMarket(params.id, await readJsonStrict(req))),
  );
  router.delete('/markets/:id', async ({ params }) => {
    await deleteCustomMarket(params.id);
    return ok();
  });

  router.get('/data/export', async ({ url }) => {
    const only = url.searchParams.get('person') ?? undefined;
    return download(await exportZip(only), ZIP, `cvmaker-${only ?? 'all'}-${timestamp().slice(0, 8)}.zip`);
  });
  router.post('/data/import', async ({ req }) => {
    const file = (await req.formData()).get('file');
    if (!(file instanceof File)) throw new UserError('errors.missingFile');
    if (file.size > MAX_ZIP_BYTES) throw new UserError('errors.exportTooLarge');
    return json(await importZip(new Uint8Array(await file.arrayBuffer())));
  });
}

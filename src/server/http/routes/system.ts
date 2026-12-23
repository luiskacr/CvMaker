/**
 * Endpoints outside a person:
 *   /agent/inbox    API for external agents (token required): propose a job and check its status. It never reads profiles.
 *   /data/...       export and import of people's data.
 *   /markets        the catalog of countries/regions and their job sites (bundled plus custom).
 */
import { UserError } from '../../errors.ts';
import { exportZip, importZip } from '../../services/data-transfer.ts';
import { checkAgentToken, propose, proposalStatus } from '../../services/inbox.ts';
import { deleteCustomMarket, listMarkets, saveCustomMarket } from '../../services/markets.ts';
import { timestamp } from '../../storage/store.ts';
import { download, json, ok, readJsonStrict, requestLanguage } from '../respond.ts';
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
    return json(await importZip(new Uint8Array(await file.arrayBuffer())));
  });
}

/**
 * Entry point of the local API (`/api/*`). Next.js forwards every request here; this module checks that it
 * comes from this computer, finds the route and turns errors into HTTP responses.
 */
import { errorResponse, notFound, requestLanguage } from './respond.ts';
import { Router } from './router.ts';
import { registerJobRoutes } from './routes/jobs.ts';
import { registerLibraryRoutes } from './routes/library.ts';
import { registerPeopleRoutes } from './routes/people.ts';
import { registerSystemRoutes } from './routes/system.ts';
import { translator } from '../../core/i18n.ts';
import { hasSession, isAllowedRequest } from './security.ts';

function buildRouter() {
  const router = new Router();
  registerSystemRoutes(router);
  // More specific routes first: jobs and library documents before the generic person routes.
  registerJobRoutes(router);
  registerLibraryRoutes(router);
  registerPeopleRoutes(router);
  return router;
}

let router: Router | null = null;

/** Handles one API request. `path` is the part after `/api/`, split by `/`. */
export async function handleApiRequest(req: Request, path: string[]): Promise<Response> {
  if (!isAllowedRequest(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  if (!hasSession(req, path)) {
    const t = translator(requestLanguage(req));
    return Response.json(
      { error: t('errors.sessionRequired'), code: 'errors.sessionRequired' },
      { status: 403 },
    );
  }
  router ??= buildRouter();
  try {
    const match = router.match(req.method, path);
    if (!match) return notFound();
    return await match.handler({ req, url: new URL(req.url), params: match.params });
  } catch (e) {
    return errorResponse(e, requestLanguage(req));
  }
}

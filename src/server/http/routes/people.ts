/** Person endpoints: profile, settings, sources, inbox, calendar, companies, assistant and AI connections. */
import { applyEmail } from '../../../core/application.ts';
import { upgradeMessage } from '../../../core/i18n.ts';
import { metrics } from '../../../core/metrics.ts';
import { ensureIds, profileIssues } from '../../../core/profile.ts';
import { Application, Config, Goals, Profile, Salary } from '../../../core/schema.ts';
import { UserError } from '../../errors.ts';
import { readUpload } from '../../documents/upload.ts';
import {
  askAssistant,
  askCoach,
  assistantHistory,
  clearAssistant,
  clearCoach,
  coachHistory,
} from '../../ai/chat.ts';
import { renderPrompt } from '../../ai/prompts.ts';
import { detectProviders, routeFromBody, runAi } from '../../ai/providers/index.ts';
import { checkCompany } from '../../services/company-monitor.ts';
import { addCalendarEvent, calendarEvents, toIcs } from '../../services/calendar.ts';
import { connectMcpApp, disconnectMcpApp, listMcpApps } from '../../services/ai-apps.ts';
import { decide, listInbox, mcpServerPath } from '../../services/inbox.ts';
import { fetchPosting } from '../../services/job-fetcher.ts';
import { jobPath, loadJobSummaries } from '../../storage/jobs.ts';
import {
  createPersonWithConfig,
  deletePerson,
  deleteCompany,
  listCompanies,
  listPeopleSummaries,
  loadPerson,
  personFile,
  readList,
  readSalary,
  saveCompany,
  writeList,
} from '../../storage/people.ts';
import {
  agentToken,
  backupFile,
  listFiles,
  personPath,
  readData,
  readOptional,
  readText,
  removeFile,
  timestamp,
  writeData,
} from '../../storage/store.ts';
import { createScopeCv, personScope } from '../document-scope.ts';
import { download, json, ok, readJson, readJsonStrict } from '../respond.ts';
import type { Router } from '../router.ts';
import { registerDocumentRoutes } from './documents.ts';

const SAFE_FILE = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
const MAX_SOURCE_BYTES = 50e6;
const LISTS = ['stories', 'growth', 'searches'] as const;

/** Saved AI results may come from older versions, whose warnings were plain text: upgrade them on read. */
function withUpgradedWarnings(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const v = value as { warnings?: unknown[]; suggestions?: { warnings?: unknown[] }[] };
  const upgrade = (list: unknown) => (Array.isArray(list) ? list.map(upgradeMessage) : []);
  return {
    ...v,
    ...(v.warnings ? { warnings: upgrade(v.warnings) } : {}),
    ...(Array.isArray(v.suggestions)
      ? { suggestions: v.suggestions.map((s) => ({ ...s, warnings: upgrade(s.warnings) })) }
      : {}),
  };
}

/** The source that looks like a LinkedIn copy: the last one tagged so, or a LinkedIn PDF imported as a CV. */
async function guessLinkedinSource(id: string): Promise<string> {
  const names = await listFiles(personPath(id, 'sources'));
  const tagged = names.filter((n) => n.startsWith('linkedin')).pop();
  if (tagged) return tagged;
  for (const name of [...names].reverse()) {
    const text = (await readText(personPath(id, 'sources', name))) ?? '';
    if (/linkedin\.com\/in\//i.test(text) && /(Aptitudes principales|Top Skills|Extracto|Summary)/.test(text))
      return name;
  }
  return '';
}

export function registerPeopleRoutes(router: Router) {
  router.get('/people', async () => json(await listPeopleSummaries()));
  router.post('/people', async ({ req }) =>
    json({ id: await createPersonWithConfig(Config.parse(await readJsonStrict(req))) }),
  );

  router.delete('/people/:id', async ({ params: { id } }) => {
    await deletePerson(id);
    return json({ ok: true });
  });

  /** Everything the person pages need in one request. */
  router.get('/people/:id', async ({ params: { id } }) => {
    const data = await loadPerson(id);
    return json({
      ...data,
      issues: profileIssues(data.profile),
      sources: await listFiles(personPath(id, 'sources')),
      career: await readData(personFile(id, 'career')),
      linkedin: withUpgradedWarnings(await readData(personFile(id, 'linkedin'))),
      salary: await readSalary(id),
      salaryAdvice: withUpgradedWarnings(await readData(personFile(id, 'salaryAdvice'))),
      patterns: await readData(personFile(id, 'patterns')),
      explore: await readData(personFile(id, 'explore')),
      linkedinSource: await guessLinkedinSource(id),
    });
  });

  // --- Settings and profile ---

  const putSchema = (name: 'config' | 'goals' | 'salary', schema: { parse: (v: unknown) => unknown }) =>
    router.put(`/people/:id/${name}`, async ({ req, params: { id } }) => {
      await loadPerson(id);
      await writeData(personFile(id, name), schema.parse(await readJsonStrict(req)));
      return ok();
    });
  putSchema('config', Config);
  putSchema('goals', Goals);
  putSchema('salary', Salary);

  /** Autosave keeps at most one backup every 10 minutes; replacing the whole profile always backs up. */
  router.put('/people/:id/profile', async ({ req, params: { id } }) => {
    await loadPerson(id);
    const body = (await readJsonStrict(req)) as Record<string, unknown>;
    const profile = ensureIds(Profile.parse(body));
    const file = personFile(id, 'profile');
    await backupFile(file, body.replace ? 0 : 10);
    await writeData(file, profile);
    return json({ profile, issues: profileIssues(profile) });
  });

  router.put('/people/:id/linkedin-done', async ({ req, params: { id } }) => {
    const current = (await readData(personFile(id, 'linkedin'))) as Record<string, unknown> | null;
    const { done } = await readJson(req);
    if (current) {
      await writeData(personFile(id, 'linkedin'), {
        ...current,
        done: (Array.isArray(done) ? done : []).map(String).slice(0, 100),
      });
    }
    return ok();
  });

  // --- Sources: CV and LinkedIn texts the import reads ---

  router.post('/people/:id/source', async ({ req, params: { id } }) => {
    await loadPerson(id);
    const form = await req.formData();
    const kind = form.get('kind') === 'linkedin' ? 'linkedin' : 'cv';
    const file = form.get('file');
    if (file instanceof File && file.size > MAX_SOURCE_BYTES) throw new UserError('errors.max50mb');
    const text =
      file instanceof File
        ? await readUpload(file.name, new Uint8Array(await file.arrayBuffer()))
        : String(form.get('text') ?? '').trim();
    if (text.length < 30) throw new UserError('errors.textTooShort');
    const isLinkedinZip = file instanceof File && file.name.toLowerCase().endsWith('.zip');
    await writeData(
      personPath(id, 'sources', `${isLinkedinZip ? 'linkedin' : kind}-${timestamp()}.md`),
      text,
    );
    return json({ sources: await listFiles(personPath(id, 'sources')) });
  });

  router.post('/people/:id/source/delete', async ({ req, params: { id } }) => {
    const { name } = await readJson(req);
    if (typeof name !== 'string' || !SAFE_FILE.test(name)) throw new UserError('errors.invalidFile');
    await removeFile(personPath(id, 'sources', name));
    return json({ sources: await listFiles(personPath(id, 'sources')) });
  });

  // --- General CV (the shared document endpoints plus creation from the profile) ---

  const scope = async ({ params }: { params: Record<string, string> }) =>
    personScope(params.id, await loadPerson(params.id));
  router.post('/people/:id/cv-create', async (ctx) =>
    json({ cv: await createScopeCv(await scope(ctx), await readJson(ctx.req), null) }),
  );
  registerDocumentRoutes(router, '/people/:id', scope, { tasks: true });

  // --- Lists: stories, growth topics, saved searches ---

  for (const list of LISTS) {
    router.get(`/people/:id/${list}`, async ({ params: { id } }) => json(await readList(id, list)));
    router.put(`/people/:id/${list}`, async ({ req, params: { id } }) => {
      await writeList(id, list, await readJsonStrict(req));
      return ok();
    });
  }

  // --- Inbox ---

  router.get('/people/:id/inbox', async ({ params: { id } }) => json(await listInbox(id)));
  router.post('/people/:id/inbox/:item/:action', async ({ params: { id, item, action } }) =>
    json(await decide(id, item, action)),
  );

  // --- Calendar and metrics ---

  router.get('/people/:id/calendar', async ({ params: { id } }) => json(await calendarEvents(id)));
  router.post('/people/:id/calendar', async ({ req, params: { id } }) => {
    await addCalendarEvent(id, await readJson(req));
    return ok();
  });
  router.get('/people/:id/calendar/cvmaker.ics', async ({ params: { id } }) =>
    download(toIcs(await calendarEvents(id)), 'text/calendar; charset=utf-8', 'cvmaker.ics'),
  );
  router.get('/people/:id/calendar/cvmaker.ics/:event', async ({ params: { id, event } }) =>
    download(
      toIcs((await calendarEvents(id)).filter((e) => e.id === event)),
      'text/calendar; charset=utf-8',
      'cvmaker.ics',
    ),
  );
  router.get('/people/:id/metrics', async ({ params: { id } }) => json(metrics(await loadJobSummaries(id))));

  /** Applies an email the person confirmed: recorded in the history, and optionally advance or close. */
  router.post('/people/:id/mail-apply', async ({ req, params: { id } }) => {
    const body = await readJson(req);
    const file = jobPath(id, String(body.jobId ?? ''), 'application.json');
    const application = await readOptional(file, Application);
    if (!application) throw new UserError('errors.logApplicationFirst');
    await writeData(
      file,
      applyEmail(application, {
        summary: String(body.summary ?? ''),
        action: String(body.action ?? ''),
        reason: body.reason,
      }),
    );
    return ok();
  });

  // --- Companies ---

  router.get('/people/:id/companies', async ({ params: { id } }) => json(await listCompanies(id)));
  router.put('/people/:id/companies/:company', async ({ req, params: { id, company } }) => {
    await saveCompany(id, company, await readJsonStrict(req));
    return ok();
  });
  router.delete('/people/:id/companies/:company', async ({ params: { id, company } }) => {
    await deleteCompany(id, company);
    return ok();
  });
  router.post('/people/:id/companies/:company/check', async ({ params: { id, company } }) =>
    json(await checkCompany(id, company)),
  );
  router.post('/people/:id/fetch-job', async ({ req }) =>
    json(await fetchPosting(String((await readJson(req)).url ?? ''))),
  );

  // --- Assistant and achievement coach ---

  const runOptions = (body: Record<string, unknown>, signal: AbortSignal) => ({
    route: routeFromBody(body),
    signal,
  });
  router.get('/people/:id/chat/:scope', async ({ params: { id, scope } }) =>
    json(await assistantHistory(id, scope)),
  );
  router.delete('/people/:id/chat/:scope', async ({ params: { id, scope } }) => {
    await clearAssistant(id, scope);
    return ok();
  });
  router.post('/people/:id/chat/:scope', async ({ req, params: { id, scope } }) => {
    const body = await readJson(req);
    return json(
      await askAssistant(
        id,
        await loadPerson(id),
        scope,
        String(body.message ?? ''),
        runOptions(body, req.signal),
      ),
    );
  });
  router.get('/people/:id/coach/:position', async ({ params: { id, position } }) =>
    json(await coachHistory(id, position)),
  );
  router.delete('/people/:id/coach/:position', async ({ params: { id, position } }) => {
    await clearCoach(id, position);
    return ok();
  });
  router.post('/people/:id/coach/:position', async ({ req, params: { id, position } }) => {
    const body = await readJson(req);
    return json(
      await askCoach(
        id,
        await loadPerson(id),
        position,
        String(body.message ?? ''),
        runOptions(body, req.signal),
      ),
    );
  });

  // --- AI connections and agents ---

  router.get('/people/:id/ai', async () => json(await detectProviders()));
  router.get('/people/:id/ai/refresh', async () => json(await detectProviders(true)));
  router.post('/people/:id/ai/test', async ({ req }) => {
    const body = await readJson(req);
    const started = Date.now();
    const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };
    const raw = await runAi(String(body.provider ?? ''), renderPrompt('system/connection-test', {}), schema, {
      model: String(body.model ?? ''),
      signal: req.signal,
    });
    return json({ ok: /"ok"\s*:\s*true/.test(raw), ms: Date.now() - started, sample: raw.slice(0, 200) });
  });
  // Chat apps and agents connected over MCP: list, connect (writes CvMaker into their settings), disconnect.
  router.get('/people/:id/ai/apps', async () => json(await listMcpApps()));
  router.post('/people/:id/ai/apps/:app', async ({ params }) => {
    await agentToken(); // The MCP server needs the token to exist.
    await connectMcpApp(params.app);
    return ok();
  });
  router.delete('/people/:id/ai/apps/:app', async ({ params }) => {
    await disconnectMcpApp(params.app);
    return ok();
  });
  const agentInfo = async (req: Request, renew: boolean) =>
    json({
      token: await agentToken(renew),
      mcp: mcpServerPath(),
      url: `http://${req.headers.get('host')}/api/agent/inbox`,
    });
  router.get('/people/:id/agent', ({ req }) => agentInfo(req, false));
  router.post('/people/:id/agent/renew', ({ req }) => agentInfo(req, true));
}

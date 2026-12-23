/**
 * Agent inbox. External agents (through MCP or the local API) and the company monitor propose jobs here.
 * Proposals are untrusted content: they are stored as text and the person accepts, postpones or dismisses them.
 * Agents can never read profiles.
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { DEFAULT_LANG, translator } from '../../core/i18n.ts';
import { Config, InboxItem, Proposal } from '../../core/schema.ts';
import { AuthError, NotFoundError, UserError } from '../errors.ts';
import { createJob, listJobIds, normalizeUrl, readJobMeta } from '../storage/jobs.ts';
import {
  agentToken,
  listFiles,
  listPeople,
  personPath,
  readData,
  readOptional,
  slug,
  writeData,
} from '../storage/store.ts';

/** Maximum open (new or postponed) proposals per person, so a misbehaving agent cannot flood the inbox. */
const MAX_OPEN = 300;
const ITEM_ID = /^[a-z0-9-]{1,40}$/;
const sameRole = (a: { title: string; company: string }, b: { title: string; company: string }) =>
  !!b.company && slug(`${a.title} ${a.company}`, 200) === slug(`${b.title} ${b.company}`, 200);

const itemPath = (person: string, id: string) => {
  if (!ITEM_ID.test(id)) throw new UserError('errors.invalidId');
  return personPath(person, 'inbox', `${id}.json`);
};

/** Checks the `Authorization: Bearer <token>` header in constant time. */
export async function checkAgentToken(req: Request) {
  const received = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const expected = Buffer.from(await agentToken());
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new AuthError('errors.invalidToken');
  }
}

export async function listInbox(person: string): Promise<InboxItem[]> {
  const out: InboxItem[] = [];
  for (const f of (await listFiles(personPath(person, 'inbox'))).filter((x) => x.endsWith('.json'))) {
    const item = await readOptional(personPath(person, 'inbox', f), InboxItem);
    if (item) out.push(item);
  }
  return out.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

/** Marks duplicates by link or by title + company, against saved jobs and the inbox. Never merges anything. */
async function findDuplicate(
  person: string,
  p: { url: string; title: string; company: string },
): Promise<string> {
  const url = normalizeUrl(p.url);
  const matches = (x: { url: string; title: string; company: string }) =>
    (url && normalizeUrl(x.url) === url) || sameRole(x, p);
  for (const id of await listJobIds(person)) {
    const meta = await readJobMeta(person, id);
    if (meta && matches(meta)) return `job:${id}`;
  }
  const hit = (await listInbox(person)).find(matches);
  return hit ? `inbox:${hit.id}` : '';
}

/** Stores a proposal for the person to review. The person is optional when there is only one. */
export async function propose(body: unknown) {
  const parsed = Proposal.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new UserError('errors.invalidProposal', { details });
  }
  const people = await listPeople();
  const person = parsed.data.person ?? (people.length === 1 ? people[0] : '');
  if (!person || !people.includes(person)) {
    throw people.length > 1
      ? new UserError('errors.choosePerson', { people: people.join(', ') })
      : new UserError('errors.personNotFound2');
  }
  const open = (await listInbox(person)).filter((x) => x.status === 'new' || x.status === 'later');
  if (open.length >= MAX_OPEN) throw new UserError('errors.inboxFull');

  const { person: _, ...data } = parsed.data;
  const item = await addInboxItem(person, { ...data, duplicateOf: await findDuplicate(person, data) });
  return { id: item.id, person, status: item.status, duplicateOf: item.duplicateOf };
}

/** Writes a new inbox item. Also used by the company monitor. */
export async function addInboxItem(
  person: string,
  data: Omit<InboxItem, 'id' | 'receivedAt' | 'status' | 'jobId' | 'duplicateOf'> & { duplicateOf?: string },
): Promise<InboxItem> {
  const item = InboxItem.parse({
    ...data,
    id: randomUUID().slice(0, 8),
    receivedAt: new Date().toISOString(),
    status: 'new',
    jobId: '',
    duplicateOf: data.duplicateOf ?? '',
  });
  await writeData(itemPath(person, item.id), item);
  return item;
}

/** What an agent may know about its proposal: only its status. */
export async function proposalStatus(id: string) {
  for (const person of await listPeople()) {
    const raw = await readData(itemPath(person, id));
    if (raw) {
      const item = InboxItem.parse(raw);
      return { id, status: item.status, jobId: item.jobId, duplicateOf: item.duplicateOf };
    }
  }
  throw new NotFoundError('errors.proposalNotFound');
}

/** The person decides. Accepting saves the job with the original text; the person asks for the analysis. */
export async function decide(person: string, id: string, action: string): Promise<InboxItem> {
  const file = itemPath(person, id);
  const raw = await readData(file);
  if (!raw) throw new NotFoundError('errors.proposalNotFound');
  const item = InboxItem.parse(raw);
  if (action === 'accept') {
    if (item.jobId) return item;
    // Written in the person's language: it becomes part of the saved job text.
    const t = translator(
      (await readOptional(personPath(person, 'config.yml'), Config))?.uiLanguage ?? DEFAULT_LANG,
    );
    const footer = [
      item.location && t('server.location', { location: item.location }),
      t('server.proposedBy', { agent: item.agent }),
    ]
      .filter(Boolean)
      .join('\n');
    item.jobId = await createJob(person, {
      title: item.title,
      company: item.company,
      url: item.url,
      text: `${item.text}\n\n---\n${footer}`,
    });
    item.status = 'accepted';
  } else if (action === 'later' || action === 'dismissed' || action === 'new') {
    item.status = action;
  } else {
    throw new UserError('errors.invalidAction');
  }
  await writeData(file, item);
  return item;
}

/** Path to the MCP server script, shown in Settings so the person can configure agents. */
export const mcpServerPath = () => process.env.CVMAKER_MCP ?? path.join(process.cwd(), 'scripts', 'mcp.mjs');

import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { InboxItem, JobMeta, Proposal } from './schema.ts';
import * as db from './store.ts';
import { UserError } from './files.ts';

const norm = (t: string) => db.slug(t, 200);
const MAX_OPEN = 300;

export class AuthError extends UserError {}
export async function checkToken(req: Request) {
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const want = await db.agentToken();
  const a = Buffer.from(got),
    b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new AuthError('Token no válido / Invalid token');
}
export async function listInbox(person: string): Promise<InboxItem[]> {
  const out: InboxItem[] = [];
  for (const f of (await db.list(db.dir(person, 'inbox'))).filter((x) => x.endsWith('.json'))) {
    const r = InboxItem.safeParse(await db.read(db.dir(person, 'inbox', f)));
    if (r.success) out.push(r.data);
  }
  return out.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
/** Marca duplicados por enlace o por puesto + empresa, contra vacantes guardadas y la bandeja. No fusiona nada. */
async function findDuplicate(
  person: string,
  p: { url: string; title: string; company: string },
): Promise<string> {
  const key = norm(`${p.title} ${p.company}`),
    url = p.url.replace(/[?#].*$/, '').replace(/\/$/, '');
  for (const j of (await db.list(db.dir(person, 'jobs'))).filter((x) => db.SAFE.test(x))) {
    const m = JobMeta.safeParse(await db.read(db.dir(person, 'jobs', j, 'job.yml')));
    if (
      m.success &&
      ((url && m.data.url.replace(/[?#].*$/, '').replace(/\/$/, '') === url) ||
        (p.company && norm(`${m.data.title} ${m.data.company}`) === key))
    )
      return `job:${j}`;
  }
  const hit = (await listInbox(person)).find(
    (x) =>
      (url && x.url.replace(/[?#].*$/, '').replace(/\/$/, '') === url) ||
      (p.company && norm(`${x.title} ${x.company}`) === key),
  );
  return hit ? `inbox:${hit.id}` : '';
}
export async function propose(body: unknown) {
  const r = Proposal.safeParse(body);
  if (!r.success)
    throw new UserError(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  const people = await db.people();
  const person = r.data.person ?? (people.length === 1 ? people[0] : '');
  if (!person || !people.includes(person))
    throw new UserError(
      people.length > 1
        ? `Indique "person": ${people.join(', ')}`
        : 'Persona no encontrada / Person not found',
    );
  if ((await listInbox(person)).filter((x) => x.status === 'new' || x.status === 'later').length >= MAX_OPEN)
    throw new UserError('La bandeja está llena / Inbox is full');
  const { person: _, ...data } = r.data;
  const item: InboxItem = {
    ...data,
    id: randomUUID().slice(0, 8),
    receivedAt: new Date().toISOString(),
    status: 'new',
    jobId: '',
    duplicateOf: await findDuplicate(person, data),
  };
  await db.write(db.dir(person, 'inbox', `${item.id}.json`), item);
  return { id: item.id, person, status: item.status, duplicateOf: item.duplicateOf };
}
export async function proposalStatus(id: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new UserError('Id no válido / Invalid id');
  for (const p of await db.people()) {
    const v = await db.read(db.dir(p, 'inbox', `${id}.json`));
    if (v) {
      const i = InboxItem.parse(v);
      return { id, status: i.status, jobId: i.jobId, duplicateOf: i.duplicateOf };
    }
  }
  throw new UserError('Propuesta no encontrada / Proposal not found');
}
/** La persona decide. Aceptar crea la vacante con el texto original; el análisis lo pide ella. */
export async function decide(person: string, id: string, action: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new UserError('Id no válido / Invalid id');
  const file = db.dir(person, 'inbox', `${id}.json`),
    item = InboxItem.parse(await db.read(file));
  if (action === 'accept') {
    if (item.jobId) return item;
    const meta = JobMeta.parse({
      title: item.title,
      company: item.company,
      url: item.url,
      created: new Date().toISOString(),
    });
    const job = await db.createDir(
      db.dir(person, 'jobs'),
      `${meta.created.slice(0, 7)}-${db.slug(meta.company || meta.title, 30) || 'vacante'}`,
    );
    const header = [item.location && `Ubicación: ${item.location}`, `Propuesta por: ${item.agent}`]
      .filter(Boolean)
      .join('\n');
    await db.write(db.dir(person, 'jobs', job, 'job.md'), `${item.text}\n\n---\n${header}`);
    await db.write(db.dir(person, 'jobs', job, 'job.yml'), meta);
    item.status = 'accepted';
    item.jobId = job;
  } else if (action === 'later' || action === 'dismissed' || action === 'new') item.status = action;
  else throw new UserError('Acción no válida / Invalid action');
  await db.write(file, item);
  return item;
}
export const mcpPath = () => process.env.CVMAKER_MCP ?? path.join(process.cwd(), 'scripts', 'mcp.mjs');

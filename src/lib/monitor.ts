import { randomUUID } from 'node:crypto';
import { fetchPosting, listPostings, type Posting } from './fetchjob.ts';
import { listInbox } from './inbox.ts';
import { Company, Config, InboxItem, JobMeta, SavedSearch } from './schema.ts';
import * as db from './store.ts';

/** Código de país para las APIs que filtran por país. Regiones (remoto, Europa) no filtran. */
const ISO: Record<string, string> = {
  cr: 'cr',
  us: 'us',
  ca: 'ca',
  mx: 'mx',
  co: 'co',
  es: 'es',
  de: 'de',
  uk: 'gb',
  nl: 'nl',
};
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const words = (k: string) =>
  k
    .split(',')
    .map((x) => norm(x.trim()))
    .filter(Boolean);

export async function readSearches(id: string): Promise<SavedSearch[]> {
  const v = await db.read(db.dir(id, 'searches.yml'));
  return Array.isArray(v)
    ? v
        .map((x) => SavedSearch.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data!)
    : [];
}

/** Revisa la página de empleos de una empresa y manda a la Bandeja lo nuevo que coincide. */
export async function checkCompany(
  id: string,
  slug: string,
): Promise<{ found: number; matched: number; proposed: number; error?: string }> {
  const file = db.dir(id, 'companies', `${slug}.yml`),
    c = Company.parse(await db.read(file));
  if (!c.careersUrl) return { found: 0, matched: 0, proposed: 0, error: 'Sin página de empleos' };
  const config = Config.parse(await db.read(db.dir(id, 'config.yml')));
  const countries = [...new Set(config.markets.map((m) => ISO[m]).filter(Boolean))];
  let list: Posting[];
  try {
    list = await listPostings(c.careersUrl, countries);
  } catch (e) {
    await db.write(file, { ...c, lastChecked: new Date().toISOString(), lastError: (e as Error).message });
    return { found: 0, matched: 0, proposed: 0, error: (e as Error).message };
  }
  // Palabras de la empresa; si no tiene, las de las búsquedas guardadas; si no hay ninguna, todo.
  const kw = words(c.keywords).length
    ? words(c.keywords)
    : (await readSearches(id)).flatMap((s) => words(s.keywords));
  const match = (p: Posting) => !kw.length || kw.some((k) => norm(`${p.title} ${p.location}`).includes(k));
  const seen = new Set(c.seen),
    matched = list.filter(match),
    fresh = matched.filter((p) => !seen.has(p.id));
  const inbox = await listInbox(id),
    jobs = new Set<string>();
  for (const j of (await db.list(db.dir(id, 'jobs'))).filter((x) => db.SAFE.test(x))) {
    const m = JobMeta.safeParse(await db.read(db.dir(id, 'jobs', j, 'job.yml')));
    if (m.success && m.data.url) jobs.add(m.data.url);
  }
  let proposed = 0;
  for (const p of fresh.slice(0, 15)) {
    if (jobs.has(p.url) || inbox.some((x) => x.url === p.url)) continue;
    let detail: Posting = p;
    try {
      if (p.source !== `${new URL(c.careersUrl).hostname} (enlaces)`)
        detail = { ...p, ...(await fetchPosting(p.url)), url: p.url };
    } catch {
      /* queda el resumen */
    }
    const text =
      detail.text.length >= 80
        ? detail.text
        : `${p.title}\n${p.location}\nVacante publicada en la página de empleos de ${c.name}. Abra el enlace para ver el detalle: ${p.url}`;
    const item = InboxItem.parse({
      id: randomUUID().slice(0, 8),
      receivedAt: new Date().toISOString(),
      status: 'new',
      title: p.title.slice(0, 200),
      company: c.name,
      location: p.location,
      url: p.url,
      text: text.slice(0, 50000),
      note: kw.length
        ? `Coincide con: ${kw.filter((k) => norm(`${p.title} ${p.location}`).includes(k)).join(', ')}`
        : 'Nueva en la página de empleos',
      agent: 'Monitor de empresas',
    });
    await db.write(db.dir(id, 'inbox', `${item.id}.json`), item);
    proposed++;
  }
  await db.write(file, {
    ...c,
    lastChecked: new Date().toISOString(),
    lastCount: list.length,
    lastError: '',
    seen: [...new Set([...c.seen, ...list.map((p) => p.id)])].slice(-5000),
  });
  return { found: list.length, matched: matched.length, proposed };
}

/** Revisión diaria de las empresas vigiladas de todas las personas. */
export async function dailyMonitor() {
  for (const id of await db.people())
    for (const f of (await db.list(db.dir(id, 'companies'))).filter((x) => x.endsWith('.yml'))) {
      const c = Company.safeParse(await db.read(db.dir(id, 'companies', f)));
      if (
        c.success &&
        c.data.watch &&
        c.data.careersUrl &&
        (!c.data.lastChecked || Date.now() - new Date(c.data.lastChecked).getTime() > 20 * 3600e3)
      )
        await checkCompany(id, f.slice(0, -4));
    }
}

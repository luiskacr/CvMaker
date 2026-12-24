import { isIP } from 'node:net';
import { UserError } from '../errors.ts';
import { assertPublicHost, isPrivateAddress } from './net-guard.ts';

/**
 * Reads job postings from public pages. Uses the platform's public API when there is one (Greenhouse, Lever,
 * Ashby, SmartRecruiters); otherwise reads the page: first its structured data (schema.org JobPosting), then its text.
 * LinkedIn, Indeed and Glassdoor are never read because their terms forbid it: the person copies and pastes.
 */
export type Posting = {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  text: string;
  posted: string;
  source: string;
};
/** Sites whose terms forbid automated reading. The person copies and pastes the text instead. */
const BLOCKED = /(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+)$/i;
/** Local and private network addresses: a link must never reach services on this computer or the office network. */
const PRIVATE_HOST =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i;
/** An honest user agent: CvMaker does not pretend to be a browser. */
const USER_AGENT = 'CvMaker/0.1 (personal job search assistant; reads public job postings)';
const MAX_REDIRECTS = 5;
const MAX_BYTES = 5e6;

/** Validates a link before reading it: http(s) only, no private network, no blocked sites. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new UserError('errors.invalidLink');
  }
  if (!/^https?:$/.test(u.protocol)) {
    throw new UserError('errors.linkHttp');
  }
  if (
    PRIVATE_HOST.test(u.hostname) ||
    u.hostname.endsWith('.local') ||
    (isIP(u.hostname.replace(/^\[|\]$/g, '')) && isPrivateAddress(u.hostname))
  ) {
    throw new UserError('errors.localAddress');
  }
  if (BLOCKED.test(u.hostname)) {
    throw new UserError('errors.siteForbids');
  }
  return u;
}

/** Reads a response body, stopping as soon as it passes the size limit (never the whole thing first). */
async function readCapped(r: Response): Promise<string> {
  if (Number(r.headers.get('content-length') ?? 0) > MAX_BYTES) throw new UserError('errors.pageTooLarge');
  const reader = r.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new UserError('errors.pageTooLarge');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** GET with redirects followed by hand, so every hop is validated before it is requested. */
async function get(url: string, json = false): Promise<string> {
  let target = checkUrl(url);
  for (let hop = 0; ; hop++) {
    // The name is resolved on every hop: a public name pointing at a local address is refused too.
    await assertPublicHost(target.hostname, () => new UserError('errors.localAddress'));
    let r: Response;
    try {
      r = await fetch(target, {
        headers: {
          'user-agent': USER_AGENT,
          accept: json ? 'application/json' : 'text/html,application/xhtml+xml',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new UserError('errors.linkUnreachable');
    }
    const location = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && location) {
      if (hop >= MAX_REDIRECTS) throw new UserError('errors.tooManyRedirects');
      target = checkUrl(new URL(location, target).href);
      continue;
    }
    if (!r.ok) throw new UserError('errors.siteStatus', { status: r.status });
    return readCapped(r);
  }
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
/** HTML to readable text, keeping paragraphs and bullets. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|ul|ol|section|article|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function jsonLd(html: string): Record<string, unknown> | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const v = JSON.parse(m[1].trim()),
        all = [v, ...(Array.isArray(v) ? v : []), ...(v['@graph'] ?? [])].flat();
      const job = all.find(
        (x: Record<string, unknown>) =>
          x &&
          (x['@type'] === 'JobPosting' || (Array.isArray(x['@type']) && x['@type'].includes('JobPosting'))),
      );
      if (job) return job;
    } catch {
      // Invalid JSON-LD block: try the next one.
    }
  }
  return null;
}
const loc = (j: Record<string, unknown>) => {
  const l = [j.jobLocation].flat()[0] as { address?: Record<string, string> } | undefined,
    a = l?.address ?? {};
  return (
    [a.addressLocality, a.addressRegion, a.addressCountry].filter((x) => typeof x === 'string').join(', ') +
    (j.jobLocationType === 'TELECOMMUTE' ? ' (remote)' : '')
  );
};

/** One posting from its link. */
export async function fetchPosting(raw: string): Promise<Posting> {
  const u = checkUrl(raw),
    h = u.hostname,
    p = u.pathname.split('/').filter(Boolean);
  const out = (o: Partial<Posting>): Posting => ({
    id: '',
    title: '',
    company: '',
    location: '',
    url: u.href,
    text: '',
    posted: '',
    source: h,
    ...o,
  });
  if (/greenhouse\.io$/.test(h) && p.includes('jobs')) {
    const board = p[0] === 'embed' ? (u.searchParams.get('for') ?? '') : p[0],
      id = p[p.indexOf('jobs') + 1] ?? u.searchParams.get('token') ?? '';
    const j = JSON.parse(await get(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}`, true));
    return out({
      id: String(j.id),
      title: j.title,
      company: j.company_name ?? board,
      location: j.location?.name ?? '',
      text: htmlToText(decode(j.content ?? '')),
      posted: j.updated_at ?? '',
      source: 'Greenhouse',
    });
  }
  if (h === 'jobs.lever.co' && p.length >= 2) {
    const j = JSON.parse(await get(`https://api.lever.co/v0/postings/${p[0]}/${p[1]}`, true));
    return out({
      id: j.id,
      title: j.text,
      company: p[0],
      location: j.categories?.location ?? '',
      text: [
        j.descriptionPlain,
        ...(j.lists ?? []).map(
          (l: { text: string; content: string }) => `${l.text}\n${htmlToText(l.content)}`,
        ),
        j.additionalPlain,
      ]
        .filter(Boolean)
        .join('\n\n'),
      posted: j.createdAt ? new Date(j.createdAt).toISOString() : '',
      source: 'Lever',
    });
  }
  if (h === 'jobs.ashbyhq.com' && p.length >= 2) {
    const list =
        JSON.parse(await get(`https://api.ashbyhq.com/posting-api/job-board/${p[0]}`, true)).jobs ?? [],
      j = list.find((x: { id: string }) => x.id === p[1]);
    if (j)
      return out({
        id: j.id,
        title: j.title,
        company: p[0],
        location: j.location ?? '',
        text: j.descriptionPlain ?? htmlToText(j.descriptionHtml ?? ''),
        posted: j.publishedAt ?? '',
        source: 'Ashby',
      });
  }
  if (/smartrecruiters\.com$/.test(h) && p.length >= 2 && /^\d+/.test(p[1])) {
    const id = p[1].match(/^\d+/)![0],
      j = JSON.parse(await get(`https://api.smartrecruiters.com/v1/companies/${p[0]}/postings/${id}`, true));
    const s = j.jobAd?.sections ?? {};
    return out({
      id,
      title: j.name,
      company: j.company?.name ?? p[0],
      location: j.location?.fullLocation ?? '',
      text: ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation']
        .map((k) => (s[k] ? `${s[k].title}\n${htmlToText(s[k].text ?? '')}` : ''))
        .filter(Boolean)
        .join('\n\n'),
      posted: j.releasedDate ?? '',
      source: 'SmartRecruiters',
    });
  }
  const html = await get(u.href),
    j = jsonLd(html);
  if (j) {
    const org = j.hiringOrganization as { name?: string } | string | undefined;
    return out({
      title: String(j.title ?? ''),
      company: typeof org === 'string' ? org : (org?.name ?? ''),
      location: loc(j),
      text: htmlToText(decode(String(j.description ?? ''))),
      posted: String(j.datePosted ?? ''),
      source: `${h} (structured data)`,
    });
  }
  const body =
    html.match(/<main[\s\S]*?<\/main>/i)?.[0] ??
    html.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
    html.match(/<body[\s\S]*<\/body>/i)?.[0] ??
    html;
  const text = htmlToText(body);
  if (text.length < 200) throw new UserError('errors.noPostingText');
  return out({
    title: decode(html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim() ?? ''),
    text: text.slice(0, 50000),
    source: `${h} (page text)`,
  });
}

/** All open postings of a company, from its careers page. */
export async function listPostings(raw: string, countries: string[] = []): Promise<Posting[]> {
  const u = checkUrl(raw),
    h = u.hostname,
    p = u.pathname.split('/').filter(Boolean);
  const mk = (o: Partial<Posting>): Posting => ({
    id: '',
    title: '',
    company: '',
    location: '',
    url: '',
    text: '',
    posted: '',
    source: h,
    ...o,
  });
  if (/smartrecruiters\.com$/.test(h) && p[0]) {
    const out: Posting[] = [];
    for (const c of countries.length ? countries : [''])
      for (let off = 0; off < 1000; off += 100) {
        const r = JSON.parse(
          await get(
            `https://api.smartrecruiters.com/v1/companies/${p[0]}/postings?limit=100&offset=${off}${c ? `&country=${c}` : ''}`,
            true,
          ),
        );
        for (const j of r.content ?? [])
          out.push(
            mk({
              id: j.id,
              title: j.name,
              company: j.company?.name ?? p[0],
              location: j.location?.fullLocation ?? '',
              url: `https://jobs.smartrecruiters.com/${p[0]}/${j.id}`,
              posted: j.releasedDate ?? '',
              source: 'SmartRecruiters',
            }),
          );
        if (off + 100 >= (r.totalFound ?? 0)) break;
      }
    return out;
  }
  if (/greenhouse\.io$/.test(h) && p[0]) {
    const r = JSON.parse(
      await get(
        `https://boards-api.greenhouse.io/v1/boards/${p[0] === 'embed' ? u.searchParams.get('for') : p[0]}/jobs`,
        true,
      ),
    );
    return (r.jobs ?? []).map(
      (j: {
        id: number;
        title: string;
        location?: { name: string };
        absolute_url: string;
        updated_at: string;
      }) =>
        mk({
          id: String(j.id),
          title: j.title,
          company: p[0],
          location: j.location?.name ?? '',
          url: j.absolute_url,
          posted: j.updated_at,
          source: 'Greenhouse',
        }),
    );
  }
  if (h === 'jobs.lever.co' && p[0]) {
    const r = JSON.parse(await get(`https://api.lever.co/v0/postings/${p[0]}?mode=json`, true));
    return r.map(
      (j: {
        id: string;
        text: string;
        categories?: { location?: string };
        hostedUrl: string;
        createdAt: number;
      }) =>
        mk({
          id: j.id,
          title: j.text,
          company: p[0],
          location: j.categories?.location ?? '',
          url: j.hostedUrl,
          posted: new Date(j.createdAt).toISOString(),
          source: 'Lever',
        }),
    );
  }
  if (h === 'jobs.ashbyhq.com' && p[0]) {
    const r = JSON.parse(await get(`https://api.ashbyhq.com/posting-api/job-board/${p[0]}`, true));
    return (r.jobs ?? []).map(
      (j: { id: string; title: string; location?: string; jobUrl: string; publishedAt?: string }) =>
        mk({
          id: j.id,
          title: j.title,
          company: p[0],
          location: j.location ?? '',
          url: j.jobUrl,
          posted: j.publishedAt ?? '',
          source: 'Ashby',
        }),
    );
  }
  // Generic page: links that look like postings. A simple heuristic; the person reviews the results.
  const html = await get(u.href),
    seen = new Set<string>(),
    out: Posting[] = [];
  for (const m of html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    let href: string;
    try {
      href = new URL(decode(m[1]), u).href;
    } catch {
      continue;
    }
    const title = htmlToText(m[2]).replace(/\s+/g, ' ').trim();
    if (
      title.length < 4 ||
      title.length > 140 ||
      seen.has(href) ||
      !/(job|career|vacan|empleo|position|opening|requisition|oferta)/i.test(href) ||
      href === u.href
    )
      continue;
    seen.add(href);
    out.push(mk({ id: href, title, url: href, source: `${h} (links)` }));
  }
  return out.slice(0, 300);
}

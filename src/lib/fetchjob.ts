import { UserError } from './files.ts';

/**
 * Trae vacantes de páginas públicas. Usa la API pública cuando la plataforma la ofrece (Greenhouse, Lever, Ashby, SmartRecruiters);
 * si no, lee la página como un navegador: primero los datos estructurados (schema.org JobPosting) y si no hay, el texto.
 * LinkedIn, Indeed y Glassdoor no se leen: sus condiciones lo prohíben. Ahí se copia y pega.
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
const BLOCKED = /(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+)$/i;
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 CvMaker';

export function checkUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new UserError('Enlace no válido / Invalid link');
  }
  if (!/^https?:$/.test(u.protocol))
    throw new UserError('El enlace debe empezar con http(s):// / Link must start with http(s)://');
  // No leer la red local: evita que un enlace apunte a servicios de esta computadora o de la oficina.
  if (
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i.test(
      u.hostname,
    ) ||
    u.hostname.endsWith('.local')
  )
    throw new UserError('No se pueden leer direcciones locales / Local addresses are not allowed');
  if (BLOCKED.test(u.hostname))
    throw new UserError(
      'Este sitio no permite que otros programas lean sus páginas. Abra la vacante, copie el texto y péguelo. / This site does not allow other programs to read its pages. Copy and paste the text.',
    );
  return u;
}

async function get(url: string, json = false): Promise<string> {
  let r: Response;
  try {
    r = await fetch(url, {
      headers: { 'user-agent': UA, accept: json ? 'application/json' : 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new UserError(
      'No se pudo abrir el enlace (sin conexión o el sitio no responde) / Could not open the link',
    );
  }
  if (!r.ok) throw new UserError(`El sitio respondió ${r.status} / The site answered ${r.status}`);
  checkUrl(r.url);
  const buf = await r.arrayBuffer();
  if (buf.byteLength > 5e6) throw new UserError('Página demasiado grande / Page too large');
  return new TextDecoder().decode(buf);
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
/** HTML a texto legible, conservando párrafos y viñetas. */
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
      /* bloque inválido */
    }
  }
  return null;
}
const loc = (j: Record<string, unknown>) => {
  const l = [j.jobLocation].flat()[0] as { address?: Record<string, string> } | undefined,
    a = l?.address ?? {};
  return (
    [a.addressLocality, a.addressRegion, a.addressCountry].filter((x) => typeof x === 'string').join(', ') +
    (j.jobLocationType === 'TELECOMMUTE' ? ' (remoto)' : '')
  );
};

/** Una vacante desde su enlace. */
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
      source: `${h} (datos estructurados)`,
    });
  }
  const body =
    html.match(/<main[\s\S]*?<\/main>/i)?.[0] ??
    html.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
    html.match(/<body[\s\S]*<\/body>/i)?.[0] ??
    html;
  const text = htmlToText(body);
  if (text.length < 200)
    throw new UserError(
      'La página no trae el texto de la vacante (quizá se carga con JavaScript). Copie y pegue el texto. / The page has no job text (it may load with JavaScript). Copy and paste it.',
    );
  return out({
    title: decode(html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim() ?? ''),
    text: text.slice(0, 50000),
    source: `${h} (texto de la página)`,
  });
}

/** Todas las vacantes abiertas de una empresa, desde su página de empleos. */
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
  // Página genérica: enlaces que parecen vacantes. Es una detección simple; conviene revisar.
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
    out.push(mk({ id: href, title, url: href, source: `${h} (enlaces)` }));
  }
  return out.slice(0, 300);
}

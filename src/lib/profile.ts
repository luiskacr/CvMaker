import type { Cv, CvSection, Issue, Profile } from './schema.ts';
import { getTemplate } from './templates.ts';

const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9-]/g, '-');

/** Garantiza IDs únicos: son los que enlazan cada frase del CV con su evidencia. */
export function ensureIds(input: Profile): Profile {
  const p = structuredClone(input);
  const items: { id: string; prefix: string }[] = [];
  const add = (x: { id: string }, prefix: string) => items.push(Object.assign(x, { prefix }));
  p.experience.forEach((x) => {
    add(x, 'exp');
    x.bullets.forEach((b) => add(b, 'b'));
  });
  p.education.forEach((x) => {
    add(x, 'edu');
    x.bullets.forEach((b) => add(b, 'b'));
  });
  p.projects.forEach((x) => {
    add(x, 'pro');
    x.bullets.forEach((b) => add(b, 'b'));
  });
  p.skills.forEach((x) => add(x, 'sk'));
  p.certifications.forEach((x) => add(x, 'cer'));
  p.languages.forEach((x) => add(x, 'lan'));
  const used = new Set<string>();
  const pending: typeof items = [];
  for (const x of items) {
    x.id = clean(x.id);
    if (!x.id || used.has(x.id)) pending.push(x);
    else used.add(x.id);
  }
  for (const x of pending) {
    let n = 1;
    while (used.has(`${x.prefix}-${n}`)) n++;
    x.id = `${x.prefix}-${n}`;
    used.add(x.id);
  }
  items.forEach((x) => delete (x as { prefix?: string }).prefix);
  return p;
}

/** Texto de cada evidencia. Las viñetas incluyen el contexto de su puesto. */
export function evidence(p: Profile): Map<string, string> {
  const m = new Map<string, string>();
  const block = (id: string, head: string, bullets: { id: string; text: string }[]) => {
    m.set(id, head);
    bullets.forEach((b) => m.set(b.id, `${head} · ${b.text}`));
  };
  p.experience.forEach((x) => block(x.id, `${x.title}, ${x.company}, ${x.start}–${x.end}`, x.bullets));
  p.education.forEach((x) => block(x.id, `${x.degree}, ${x.school}, ${x.start}–${x.end}`, x.bullets));
  p.projects.forEach((x) => block(x.id, `${x.name}, ${x.role}`, x.bullets));
  [...p.skills, ...p.certifications, ...p.languages].forEach((x) => m.set(x.id, `${x.label}: ${x.text}`));
  if (p.summary) m.set('summary', p.summary);
  if (p.headline) m.set('headline', p.headline);
  return m;
}

const numbers = (t: string) =>
  (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));

/** Señala evidencia inexistente y cifras que no salen de ella. No detecta exageraciones sin números. */
export function checkClaim(text: string, ids: string[], ev: Map<string, string>): string[] {
  const out: string[] = [];
  if (!ids.length) out.push('Sin evidencia / No evidence');
  const missing = ids.filter((i) => !ev.has(i));
  if (missing.length) out.push(`Evidencia inexistente / Unknown evidence: ${missing.join(', ')}`);
  const known = new Set(numbers(ids.map((i) => ev.get(i) ?? '').join(' ')));
  const extra = [...new Set(numbers(text))].filter((n) => !known.has(n));
  if (extra.length) out.push(`Cifras sin respaldo / Unsupported numbers: ${extra.join(', ')}`);
  return out;
}

const DATE = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
const month = (d: string, last = false) => {
  const [y, m] = d.split('-').map(Number);
  return y * 12 + (m ? m - 1 : last ? 11 : 0);
};

export function profileIssues(p: Profile, now = new Date()): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], es: string, en: string) => out.push({ level, es, en });
  if (!p.contact.name) add('error', 'Falta el nombre.', 'Name is missing.');
  if (!/^\S+@\S+\.\S+$/.test(p.contact.email))
    add('error', 'Falta un correo válido.', 'A valid email is missing.');
  if (!p.contact.phone) add('warn', 'Falta el teléfono.', 'Phone is missing.');
  if (!p.headline) add('warn', 'Falta el titular profesional.', 'Headline is missing.');
  if (!p.experience.length && !p.projects.length)
    add('warn', 'No hay experiencia ni proyectos.', 'There is no experience or projects.');
  const today = now.getFullYear() * 12 + now.getMonth();
  const spans: [number, number][] = [];
  for (const x of p.experience) {
    const n = `${x.title || '—'} · ${x.company || '—'}`;
    if (!x.title || !x.company)
      add('warn', `${n}: falta cargo o empresa.`, `${n}: title or company is missing.`);
    if (!x.bullets.some((b) => b.text.trim()))
      add('warn', `${n}: no tiene logros ni tareas.`, `${n}: has no achievements or tasks.`);
    if (!DATE.test(x.start) || (x.end && !DATE.test(x.end))) {
      add('warn', `${n}: use fechas AAAA-MM o AAAA.`, `${n}: use YYYY-MM or YYYY dates.`);
      continue;
    }
    const a = month(x.start),
      b = x.end ? month(x.end, true) : today;
    if (b < a) add('error', `${n}: termina antes de empezar.`, `${n}: ends before it starts.`);
    else spans.push([a, b]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let end = spans[0]?.[1] ?? 0;
  const label = (m: number) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
  for (const [a, b] of spans) {
    if (a - end > 6)
      add(
        'info',
        `Hay un espacio entre ${label(end)} y ${label(a)}. Prepare una explicación breve.`,
        `There is a gap between ${label(end)} and ${label(a)}. Prepare a short explanation.`,
      );
    end = Math.max(end, b);
  }
  return out;
}

const MONTHS = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
export const TITLES = {
  es: {
    summary: 'Resumen profesional',
    experience: 'Experiencia',
    projects: 'Proyectos',
    education: 'Educación',
    skills: 'Habilidades',
    certifications: 'Certificaciones',
    languages: 'Idiomas',
  },
  en: {
    summary: 'Summary',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education',
    skills: 'Skills',
    certifications: 'Certifications',
    languages: 'Languages',
  },
} as const;

export function formatDates(start: string, end: string, lang: 'es' | 'en', current: boolean): string {
  const f = (d: string) => {
    const m = /^(\d{4})-(\d{2})$/.exec(d);
    return m ? `${MONTHS[lang][+m[2] - 1] ?? ''} ${m[1]}`.trim() : d;
  };
  const last = end ? f(end) : start && current ? (lang === 'es' ? 'Actualidad' : 'Present') : '';
  return [f(start), last].filter(Boolean).join(' – ');
}

export function buildCv(p: Profile, o: Pick<Cv, 'language' | 'template' | 'paper'>): Cv {
  const T = TITLES[o.language];
  const base = (key: keyof typeof T, kind: CvSection['kind']): CvSection => ({
    id: key,
    key,
    kind,
    title: T[key],
    text: '',
    entries: [],
    lines: [],
  });
  const bullets = (b: { id: string; text: string }[]) =>
    b.filter((x) => x.text.trim()).map((x) => ({ id: x.id, text: x.text, evidence: [x.id] }));
  const sections: CvSection[] = [
    { ...base('summary', 'text'), text: p.summary },
    {
      ...base('experience', 'entries'),
      entries: p.experience.map((x) => ({
        id: x.id,
        org: x.company,
        role: x.title,
        location: x.location,
        dates: formatDates(x.start, x.end, o.language, true),
        bullets: bullets(x.bullets),
      })),
    },
    {
      ...base('projects', 'entries'),
      entries: p.projects.map((x) => ({
        id: x.id,
        org: x.name,
        role: x.role,
        location: '',
        dates: formatDates(x.start, x.end, o.language, false),
        bullets: bullets(x.bullets),
      })),
    },
    {
      ...base('education', 'entries'),
      entries: p.education.map((x) => ({
        id: x.id,
        org: x.school,
        role: x.degree,
        location: x.location,
        dates: formatDates(x.start, x.end, o.language, false),
        bullets: bullets(x.bullets),
      })),
    },
    { ...base('skills', 'lines'), lines: structuredClone(p.skills) },
    { ...base('certifications', 'lines'), lines: structuredClone(p.certifications) },
    { ...base('languages', 'lines'), lines: structuredClone(p.languages) },
  ];
  const c = p.contact;
  return orderFor(
    {
      ...o,
      scale: 1,
      changes: [],
      header: {
        name: c.name,
        headline: p.headline,
        contact: [c.location, c.phone, c.email, ...c.links].filter(Boolean).join(' | '),
      },
      sections: sections.filter((x) => x.text || x.entries.length || x.lines.length),
    },
    o.template,
  );
}

export function orderFor(cv: Cv, template: string): Cv {
  const order = getTemplate(template).order;
  const pos = (k: string) => {
    const i = order.indexOf(k);
    return i < 0 ? 99 : i;
  };
  return { ...cv, template, sections: [...cv.sections].sort((a, b) => pos(a.key) - pos(b.key)) };
}

export function diffProfile(a: Profile, b: Profile): { added: string[]; removed: string[] } {
  const flat = (p: Profile) =>
    new Set(
      [
        ...[
          p.contact.name,
          p.contact.email,
          p.contact.phone,
          p.contact.location,
          ...p.contact.links,
          p.headline,
          p.summary,
        ],
        ...evidence({ ...p, summary: '', headline: '' }).values(),
      ].filter(Boolean),
    );
  const x = flat(a),
    y = flat(b);
  return { added: [...y].filter((v) => !x.has(v)), removed: [...x].filter((v) => !y.has(v)) };
}

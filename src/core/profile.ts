/**
 * Profile rules: stable evidence IDs, checks on AI claims, data-quality issues
 * and building a CV from the profile.
 */
import { languageInfo, message, translator, type Lang, type Message } from './i18n.ts';
import type { Cv, CvSection, Issue, Profile } from './schema.ts';
import { getTemplate } from './templates.ts';

const cleanId = (v: string) => v.toLowerCase().replace(/[^a-z0-9-]/g, '-');

/**
 * Makes every profile ID unique and well formed. IDs link each CV sentence to its evidence,
 * so existing IDs are kept and only missing or duplicated ones get a new `<prefix>-<n>` value.
 */
export function ensureIds(input: Profile): Profile {
  const profile = structuredClone(input);
  const items: { item: { id: string }; prefix: string }[] = [];
  const add = (item: { id: string }, prefix: string) => items.push({ item, prefix });
  for (const x of profile.experience) {
    add(x, 'exp');
    x.bullets.forEach((b) => add(b, 'b'));
  }
  for (const x of profile.education) {
    add(x, 'edu');
    x.bullets.forEach((b) => add(b, 'b'));
  }
  for (const x of profile.projects) {
    add(x, 'pro');
    x.bullets.forEach((b) => add(b, 'b'));
  }
  profile.skills.forEach((x) => add(x, 'sk'));
  profile.certifications.forEach((x) => add(x, 'cer'));
  profile.languages.forEach((x) => add(x, 'lan'));

  const used = new Set<string>();
  const pending: typeof items = [];
  for (const entry of items) {
    entry.item.id = cleanId(entry.item.id);
    if (!entry.item.id || used.has(entry.item.id)) pending.push(entry);
    else used.add(entry.item.id);
  }
  for (const { item, prefix } of pending) {
    let n = 1;
    while (used.has(`${prefix}-${n}`)) n++;
    item.id = `${prefix}-${n}`;
    used.add(item.id);
  }
  return profile;
}

/** Text of every piece of evidence, by ID. Bullets include the context of their position. */
export function evidence(p: Profile): Map<string, string> {
  const map = new Map<string, string>();
  const block = (id: string, head: string, bullets: { id: string; text: string }[]) => {
    map.set(id, head);
    for (const b of bullets) map.set(b.id, `${head} · ${b.text}`);
  };
  p.experience.forEach((x) => block(x.id, `${x.title}, ${x.company}, ${x.start}–${x.end}`, x.bullets));
  p.education.forEach((x) => block(x.id, `${x.degree}, ${x.school}, ${x.start}–${x.end}`, x.bullets));
  p.projects.forEach((x) => block(x.id, `${x.name}, ${x.role}`, x.bullets));
  for (const x of [...p.skills, ...p.certifications, ...p.languages]) map.set(x.id, `${x.label}: ${x.text}`);
  if (p.summary) map.set('summary', p.summary);
  if (p.headline) map.set('headline', p.headline);
  return map;
}

/** Numbers in a text, normalized so that "1,500" and "1.500" compare equal. */
const numbersIn = (t: string) =>
  (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));

/** Numbers in `text` that do not appear in the cited evidence. */
export function unsupportedNumbers(text: string, ids: string[], ev: Map<string, string>): string[] {
  const known = new Set(numbersIn(ids.map((i) => ev.get(i) ?? '').join(' ')));
  return [...new Set(numbersIn(text))].filter((n) => !known.has(n));
}

/**
 * Flags evidence that does not exist and numbers that do not come from it.
 * It cannot detect exaggerations without numbers ("supported" → "led"); the person reviews every change.
 */
export function checkClaim(text: string, ids: string[], ev: Map<string, string>): Message[] {
  const out: Message[] = [];
  if (!ids.length) out.push(message('warnings.noEvidence'));
  const missing = ids.filter((i) => !ev.has(i));
  if (missing.length) out.push(message('warnings.unknownEvidence', { ids: missing.join(', ') }));
  const extra = unsupportedNumbers(text, ids, ev);
  if (extra.length) out.push(message('warnings.unsupportedNumbers', { numbers: extra.join(', ') }));
  return out;
}

const DATE = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
const toMonth = (d: string, endOfYear = false) => {
  const [y, m] = d.split('-').map(Number);
  return y * 12 + (m ? m - 1 : endOfYear ? 11 : 0);
};
const monthLabel = (m: number) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;

/** Missing contact data, incomplete positions, wrong dates and employment gaps longer than six months. */
export function profileIssues(p: Profile, now = new Date()): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], key: Issue['key'], params?: Issue['params']) =>
    out.push({ level, ...message(key, params) });
  if (!p.contact.name) add('error', 'issues.nameMissing');
  if (!/^\S+@\S+\.\S+$/.test(p.contact.email)) add('error', 'issues.emailMissing');
  if (!p.contact.phone) add('warn', 'issues.phoneMissing');
  if (!p.headline) add('warn', 'issues.headlineMissing');
  if (!p.experience.length && !p.projects.length) add('warn', 'issues.noExperience');

  const today = now.getFullYear() * 12 + now.getMonth();
  const spans: [number, number][] = [];
  for (const x of p.experience) {
    const name = `${x.title || '—'} · ${x.company || '—'}`;
    if (!x.title || !x.company) add('warn', 'issues.titleOrCompany', { name });
    if (!x.bullets.some((b) => b.text.trim())) add('warn', 'issues.noBullets', { name });
    if (!DATE.test(x.start) || (x.end && !DATE.test(x.end))) {
      add('warn', 'issues.dateFormat', { name });
      continue;
    }
    const start = toMonth(x.start);
    const end = x.end ? toMonth(x.end, true) : today;
    if (end < start) add('error', 'issues.endsBeforeStart', { name });
    else spans.push([start, end]);
  }

  spans.sort((a, b) => a[0] - b[0]);
  let coveredUntil = spans[0]?.[1] ?? 0;
  for (const [start, end] of spans) {
    if (start - coveredUntil > 6)
      add('info', 'issues.gap', { from: monthLabel(coveredUntil), to: monthLabel(start) });
    coveredUntil = Math.max(coveredUntil, end);
  }
  return out;
}

export const SECTION_KEYS = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'certifications',
  'languages',
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

/** Default title of a CV section in a language (from the locale files). */
export const sectionTitle = (key: SectionKey, lang: Lang) => translator(lang)(`cv.${key}`);

/** "2021-03" + "" → "Mar 2021 – Present", in the CV's language (month names come from Intl). */
export function formatDates(start: string, end: string, lang: Lang, current: boolean): string {
  const month = new Intl.DateTimeFormat(languageInfo(lang).locale, { month: 'short', timeZone: 'UTC' });
  const fmt = (d: string) => {
    const m = /^(\d{4})-(\d{2})$/.exec(d);
    return m ? `${month.format(new Date(Date.UTC(+m[1], +m[2] - 1, 1))).replace('.', '')} ${m[1]}` : d;
  };
  const last = end ? fmt(end) : start && current ? translator(lang)('cv.present') : '';
  return [fmt(start), last].filter(Boolean).join(' – ');
}

/** A first CV built from the profile. Every bullet cites the profile item it comes from. */
export function buildCv(p: Profile, options: Pick<Cv, 'language' | 'template' | 'paper'>): Cv {
  const section = (key: SectionKey, kind: CvSection['kind']): CvSection => ({
    id: key,
    key,
    kind,
    title: sectionTitle(key, options.language),
    text: '',
    entries: [],
    lines: [],
  });
  const bullets = (list: { id: string; text: string }[]) =>
    list.filter((x) => x.text.trim()).map((x) => ({ id: x.id, text: x.text, evidence: [x.id] }));
  const dates = (start: string, end: string, current: boolean) =>
    formatDates(start, end, options.language, current);

  const sections: CvSection[] = [
    { ...section('summary', 'text'), text: p.summary },
    {
      ...section('experience', 'entries'),
      entries: p.experience.map((x) => ({
        id: x.id,
        org: x.company,
        role: x.title,
        location: x.location,
        dates: dates(x.start, x.end, true),
        bullets: bullets(x.bullets),
      })),
    },
    {
      ...section('projects', 'entries'),
      entries: p.projects.map((x) => ({
        id: x.id,
        org: x.name,
        role: x.role,
        location: '',
        dates: dates(x.start, x.end, false),
        bullets: bullets(x.bullets),
      })),
    },
    {
      ...section('education', 'entries'),
      entries: p.education.map((x) => ({
        id: x.id,
        org: x.school,
        role: x.degree,
        location: x.location,
        dates: dates(x.start, x.end, false),
        bullets: bullets(x.bullets),
      })),
    },
    { ...section('skills', 'lines'), lines: structuredClone(p.skills) },
    { ...section('certifications', 'lines'), lines: structuredClone(p.certifications) },
    { ...section('languages', 'lines'), lines: structuredClone(p.languages) },
  ];
  const c = p.contact;
  return orderFor(
    {
      ...options,
      scale: 1,
      changes: [],
      header: {
        name: c.name,
        headline: p.headline,
        contact: [c.location, c.phone, c.email, ...c.links].filter(Boolean).join(' | '),
      },
      sections: sections.filter((x) => x.text || x.entries.length || x.lines.length),
    },
    options.template,
  );
}

/** Applies a template and sorts the sections in the order that template recommends. */
export function orderFor(cv: Cv, template: string): Cv {
  const order = getTemplate(template).order;
  const position = (key: string) => {
    const i = order.indexOf(key);
    return i < 0 ? 99 : i;
  };
  return { ...cv, template, sections: [...cv.sections].sort((a, b) => position(a.key) - position(b.key)) };
}

/** Facts that an import would add or remove, shown to the person before they accept it. */
export function diffProfile(before: Profile, after: Profile): { added: string[]; removed: string[] } {
  const facts = (p: Profile) =>
    new Set(
      [
        p.contact.name,
        p.contact.email,
        p.contact.phone,
        p.contact.location,
        ...p.contact.links,
        p.headline,
        p.summary,
        ...evidence({ ...p, summary: '', headline: '' }).values(),
      ].filter(Boolean),
    );
  const a = facts(before);
  const b = facts(after);
  return { added: [...b].filter((v) => !a.has(v)), removed: [...a].filter((v) => !b.has(v)) };
}

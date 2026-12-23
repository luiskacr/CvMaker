import { message, type Message, type MessageKey, type Params } from './i18n.ts';
import type { Cv } from './schema.ts';

/**
 * "ATS-style" reading: from the text extracted from the PDF, finds the fields a tracking system tries to
 * recognize (contact, sections, dates) and compares them with what the CV should say.
 * It is our own simulation, not a real ATS.
 */
const HEADINGS: [string, RegExp][] = [
  ['summary', /^(resumen|perfil|summary|profile|about)/i],
  ['experience', /^(experiencia|experience|employment|work history)/i],
  ['education', /^(educaci[oó]n|formaci[oó]n|education)/i],
  ['skills', /^(habilidades|aptitudes|competencias|skills)/i],
  ['projects', /^(proyectos|projects)/i],
  ['certifications', /^(certificaci|certifications|licenses)/i],
  ['languages', /^(idiomas|languages)/i],
];
const DATE =
  /\b((ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/\d{4}|\d{4})\s*[-–—]\s*((ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/\d{4}|\d{4}|actualidad|presente|present|actual|current)/gi;
const norm = (t: string) => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export type AtsRead = {
  name: string;
  email: string;
  phone: string;
  links: string[];
  sections: string[];
  dateRanges: number;
  lines: number;
};
export function atsRead(text: string): AtsRead {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const sections: string[] = [];
  for (const l of lines) {
    if (l.length > 40) continue;
    const h = HEADINGS.find(([, r]) => r.test(l));
    if (h && !sections.includes(h[0])) sections.push(h[0]);
  }
  return {
    name: lines[0] ?? '',
    email: text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? '',
    phone: text.match(/(\+?\d[\d\s().-]{6,}\d)/)?.[0]?.trim() ?? '',
    links: [
      ...new Set(
        text.match(/\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[\w-]+|github\.com\/[\w-]+)/gi) ?? [],
      ),
    ],
    sections,
    dateRanges: [...text.matchAll(DATE)].length,
    lines: lines.length,
  };
}
export type AtsCheck = Message & { ok: boolean };
export function atsCompare(cv: Cv, r: AtsRead, text: string): AtsCheck[] {
  const t = norm(text);
  const out: AtsCheck[] = [];
  const add = (ok: boolean, key: MessageKey, params?: Params) => out.push({ ok, ...message(key, params) });
  add(norm(r.name) === norm(cv.header.name), 'checks.atsName', { name: r.name || '—' });
  const email = cv.header.contact.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? '';
  add(!!email && r.email === email, 'checks.atsEmail', { email: r.email || '—' });
  add(!!r.phone, 'checks.atsPhone', { phone: r.phone || '—' });
  const wanted = cv.sections.map((s) => s.key).filter((k) => HEADINGS.some(([h]) => h === k));
  const missing = wanted.filter((k) => !r.sections.includes(k));
  if (missing.length) add(false, 'checks.atsMissingSections', { sections: missing.join(', ') });
  else add(true, 'checks.atsAllSections', { count: wanted.length });
  const entries = cv.sections
    .filter((s) => s.kind === 'entries')
    .flatMap((s) => s.entries)
    .filter((e) => e.dates.trim());
  add(r.dateRanges >= entries.length, 'checks.atsDates', { read: r.dateRanges, total: entries.length });
  const lost = entries.filter((e) => !(t.includes(norm(e.role)) && t.includes(norm(e.org))));
  if (lost.length)
    add(false, 'checks.atsLostPositions', { positions: lost.map((e) => e.role || e.org).join(', ') });
  else add(true, 'checks.atsPositionsOk');
  return out;
}

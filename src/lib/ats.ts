import type { Cv } from './schema.ts';

/**
 * Lectura "como un ATS": a partir del texto que se extrae del PDF, busca los campos que un sistema intenta reconocer
 * (contacto, secciones, fechas) y lo compara con lo que el CV debería decir. Es una simulación propia, no un ATS real.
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
export type AtsCheck = { ok: boolean; es: string; en: string };
export function atsCompare(cv: Cv, r: AtsRead, text: string): AtsCheck[] {
  const t = norm(text),
    out: AtsCheck[] = [];
  const add = (ok: boolean, es: string, en: string) => out.push({ ok, es, en });
  add(
    norm(r.name) === norm(cv.header.name),
    `Nombre reconocido: "${r.name || '—'}"`,
    `Name recognized: "${r.name || '—'}"`,
  );
  const email = cv.header.contact.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? '';
  add(
    !!email && r.email === email,
    `Correo: ${r.email || 'no encontrado'}`,
    `Email: ${r.email || 'not found'}`,
  );
  add(!!r.phone, `Teléfono: ${r.phone || 'no encontrado'}`, `Phone: ${r.phone || 'not found'}`);
  const want = cv.sections.map((s) => s.key).filter((k) => HEADINGS.some(([h]) => h === k));
  const miss = want.filter((k) => !r.sections.includes(k));
  add(
    !miss.length,
    miss.length ? `Secciones que no reconoce: ${miss.join(', ')}` : `Reconoce las ${want.length} secciones`,
    miss.length ? `Unrecognized sections: ${miss.join(', ')}` : `Recognizes all ${want.length} sections`,
  );
  const entries = cv.sections
    .filter((s) => s.kind === 'entries')
    .flatMap((s) => s.entries)
    .filter((e) => e.dates.trim());
  add(
    r.dateRanges >= entries.length,
    `Rangos de fechas leídos: ${r.dateRanges} de ${entries.length}`,
    `Date ranges read: ${r.dateRanges} of ${entries.length}`,
  );
  const lost = entries.filter((e) => !(t.includes(norm(e.role)) && t.includes(norm(e.org))));
  add(
    !lost.length,
    lost.length
      ? `Puestos que no se leen completos: ${lost.map((e) => e.role || e.org).join(', ')}`
      : 'Cada puesto se lee con su empresa',
    lost.length
      ? `Positions not fully readable: ${lost.map((e) => e.role || e.org).join(', ')}`
      : 'Each position reads with its company',
  );
  return out;
}

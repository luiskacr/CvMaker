import type { Cv } from './schema.ts';
import { cvTexts } from './render.ts';

export type Check = { ok: boolean; critical: boolean; es: string; en: string };
const norm = (t: string) =>
  t
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s­​]+/g, '');
const KNOWN =
  /resumen|perfil|experiencia|proyectos|educaci|formaci|habilidades|aptitudes|competencias|certificaci|idiomas|summary|profile|experience|projects|education|skills|certifications|languages/i;

/** Comprueba que el archivo final contiene todo el texto y en orden. Mide nuestra extracción, no un ATS real. */
export function checkFile(
  cv: Cv,
  text: string,
  bytes: number,
  pages: number | null,
  linear = false,
): Check[] {
  const hay = norm(text),
    missing: string[] = [];
  let cursor = 0,
    disorder = 0;
  for (const t of cvTexts(cv, linear)) {
    const n = norm(t),
      i = hay.indexOf(n, cursor);
    if (i >= 0) cursor = i + n.length;
    else if (hay.includes(n)) disorder++;
    else missing.push(t);
  }
  const email = cv.header.contact.match(/[^\s|]+@[^\s|]+/)?.[0];
  const odd = cv.sections.filter((s) => !KNOWN.test(s.title)).map((s) => s.title || '—');
  const out: Check[] = [
    {
      ok: !missing.length,
      critical: true,
      es: missing.length ? `No se lee: ${missing.slice(0, 3).join(' / ')}` : 'Todo el texto se puede leer',
      en: missing.length ? `Unreadable: ${missing.slice(0, 3).join(' / ')}` : 'All text is readable',
    },
    {
      ok: !disorder,
      critical: true,
      es: disorder ? `${disorder} textos fuera de orden` : 'El orden de lectura es correcto',
      en: disorder ? `${disorder} texts out of order` : 'Reading order is correct',
    },
    {
      ok: !!email && text.split(/[\s|]+/).includes(email),
      critical: true,
      es: 'Correo legible y separado',
      en: 'Email readable and separate',
    },
    {
      ok: bytes < 2.5 * 1024 * 1024,
      critical: true,
      es: `Tamaño: ${Math.ceil(bytes / 1024)} KB (máx. 2,5 MB)`,
      en: `Size: ${Math.ceil(bytes / 1024)} KB (max 2.5 MB)`,
    },
    {
      ok: !odd.length,
      critical: false,
      es: odd.length ? `Títulos poco comunes: ${odd.join(', ')}` : 'Secciones con nombres habituales',
      en: odd.length ? `Unusual headings: ${odd.join(', ')}` : 'Standard section names',
    },
  ];
  if (pages !== null)
    out.push({
      ok: pages <= 2,
      critical: false,
      es: `${pages} página(s); se recomiendan 1 o 2`,
      en: `${pages} page(s); 1 or 2 recommended`,
    });
  return out;
}

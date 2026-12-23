import { message, type Message, type MessageKey, type Params } from './i18n.ts';
import type { Cv } from './schema.ts';
import { cvReadingOrder } from './render.ts';

/** One result of an export check. `critical` failures mean the file should not be sent. */
export type Check = Message & { ok: boolean; critical: boolean };
const norm = (t: string) =>
  t
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s­​]+/g, '');
const KNOWN =
  /resumen|perfil|experiencia|proyectos|educaci|formaci|habilidades|aptitudes|competencias|certificaci|idiomas|summary|profile|experience|projects|education|skills|certifications|languages/i;

/**
 * Checks that an exported file contains all the text, in order, plus size and page count.
 * It measures our own text extraction, not a real ATS.
 */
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
  for (const t of cvReadingOrder(cv, linear)) {
    const n = norm(t),
      i = hay.indexOf(n, cursor);
    if (i >= 0) cursor = i + n.length;
    else if (hay.includes(n)) disorder++;
    else missing.push(t);
  }
  const email = cv.header.contact.match(/[^\s|]+@[^\s|]+/)?.[0];
  const odd = cv.sections.filter((s) => !KNOWN.test(s.title)).map((s) => s.title || '—');
  const kb = Math.ceil(bytes / 1024);
  const check = (ok: boolean, critical: boolean, key: MessageKey, params?: Params): Check => ({
    ok,
    critical,
    ...message(key, params),
  });
  const out: Check[] = [
    missing.length
      ? check(false, true, 'checks.unreadable', { texts: missing.slice(0, 3).join(' / ') })
      : check(true, true, 'checks.allReadable'),
    disorder
      ? check(false, true, 'checks.outOfOrder', { count: disorder })
      : check(true, true, 'checks.orderOk'),
    check(!!email && text.split(/[\s|]+/).includes(email), true, 'checks.email'),
    check(bytes < 2.5 * 1024 * 1024, true, 'checks.size', { kb }),
    odd.length
      ? check(false, false, 'checks.unusualHeadings', { titles: odd.join(', ') })
      : check(true, false, 'checks.standardHeadings'),
  ];
  if (pages !== null) out.push(check(pages <= 2, false, 'checks.pages', { pages }));
  return out;
}

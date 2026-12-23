/** Row-by-row differences between two versions of a document, with readable labels. */
import type { Translate } from './i18n.ts';
import type { Cv, Letter } from './schema.ts';

export type Row = {
  key: string;
  label: string;
  a: string;
  b: string;
  status: 'same' | 'changed' | 'added' | 'removed';
};
type Items = Map<string, [label: string, text: string]>;

function cvItems(cv: Cv, t: Translate): Items {
  const items: Items = new Map([
    ['h.name', [t('common.name'), cv.header.name]],
    ['h.headline', [t('compare.headline'), cv.header.headline]],
    ['h.contact', [t('compare.contact'), cv.header.contact]],
  ]);
  for (const s of cv.sections) {
    items.set(`s.${s.key}.title`, [`${s.title} · ${t('compare.title')}`, s.title]);
    if (s.kind === 'text') items.set(`s.${s.key}.text`, [s.title, s.text]);
    for (const l of s.lines) {
      items.set(`s.${s.key}.l.${l.id}`, [
        `${s.title} · ${l.label}`,
        [l.label, l.text].filter(Boolean).join(': '),
      ]);
    }
    for (const e of s.entries) {
      const who = [e.role, e.org].filter(Boolean).join(', ');
      items.set(`s.${s.key}.e.${e.id}`, [
        `${s.title} · ${t('compare.position')}`,
        [who, e.location, e.dates].filter(Boolean).join(' · '),
      ]);
      for (const b of e.bullets)
        items.set(`s.${s.key}.e.${e.id}.b.${b.id}`, [`${s.title} · ${e.role || e.org}`, b.text]);
    }
  }
  return items;
}

function letterItems(l: Letter, t: Translate): Items {
  const fields: [string, string, string][] = [
    ['recipient', t('common.recipient'), l.recipient],
    ['subject', t('common.subject'), l.subject],
    ['body', t('compare.body'), l.body],
    ['closing', t('common.closing'), l.closing],
  ];
  return new Map(fields.map(([key, label, value]) => [key, [label, value]]));
}

const isLetter = (x: Cv | Letter): x is Letter => (x as Letter).kind === 'letter';

export function compareDocs(a: Cv | Letter, b: Cv | Letter, t: Translate = (es) => es): Row[] {
  const items = (x: Cv | Letter) => (isLetter(x) ? letterItems(x, t) : cvItems(x, t));
  const before = items(a);
  const after = items(b);
  const out: Row[] = [];
  for (const [key, [label, textA]] of before) {
    const textB = after.get(key)?.[1];
    const status = textB === undefined ? 'removed' : textB === textA ? 'same' : 'changed';
    out.push({ key, label, a: textA, b: textB ?? '', status });
  }
  for (const [key, [label, textB]] of after) {
    if (!before.has(key)) out.push({ key, label, a: '', b: textB, status: 'added' });
  }
  return out;
}

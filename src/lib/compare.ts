import type { Letter } from './letter.ts';
import type { Cv } from './schema.ts';

/** Diferencias entre dos versiones de un documento, fila por fila, con etiquetas legibles. */
export type Row = {
  key: string;
  label: string;
  a: string;
  b: string;
  status: 'same' | 'changed' | 'added' | 'removed';
};
function cvItems(cv: Cv): Map<string, [string, string]> {
  const m = new Map<string, [string, string]>([
    ['h.name', ['Nombre', cv.header.name]],
    ['h.headline', ['Titular', cv.header.headline]],
    ['h.contact', ['Contacto', cv.header.contact]],
  ]);
  for (const s of cv.sections) {
    m.set(`s.${s.key}.title`, [`${s.title} · título`, s.title]);
    if (s.kind === 'text') m.set(`s.${s.key}.text`, [s.title, s.text]);
    s.lines.forEach((l) =>
      m.set(`s.${s.key}.l.${l.id}`, [
        `${s.title} · ${l.label}`,
        [l.label, l.text].filter(Boolean).join(': '),
      ]),
    );
    s.entries.forEach((e) => {
      const who = [e.role, e.org].filter(Boolean).join(', ');
      m.set(`s.${s.key}.e.${e.id}`, [
        `${s.title} · puesto`,
        [who, e.location, e.dates].filter(Boolean).join(' · '),
      ]);
      e.bullets.forEach((b) =>
        m.set(`s.${s.key}.e.${e.id}.b.${b.id}`, [`${s.title} · ${e.role || e.org}`, b.text]),
      );
    });
  }
  return m;
}
function letterItems(l: Letter): Map<string, [string, string]> {
  return new Map(
    (
      [
        ['Destinatario', l.recipient],
        ['Asunto', l.subject],
        ['Texto', l.body],
        ['Despedida', l.closing],
      ] as [string, string][]
    ).map(([k, v]) => [k, [k, v]]),
  );
}
export function compareDocs(a: Cv | Letter, b: Cv | Letter): Row[] {
  const isL = (x: Cv | Letter): x is Letter => (x as Letter).kind === 'letter';
  const A = isL(a) ? letterItems(a) : cvItems(a),
    B = isL(b) ? letterItems(b) : cvItems(b),
    out: Row[] = [];
  for (const [k, [label, ta]] of A) {
    const tb = B.get(k)?.[1];
    out.push({
      key: k,
      label,
      a: ta,
      b: tb ?? '',
      status: tb === undefined ? 'removed' : tb === ta ? 'same' : 'changed',
    });
  }
  for (const [k, [label, tb]] of B) if (!A.has(k)) out.push({ key: k, label, a: '', b: tb, status: 'added' });
  return out;
}

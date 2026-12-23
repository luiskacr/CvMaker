import type { Cv } from './schema.ts';

type Ref = { get: () => string; set: (v: string) => void; list?: { id: string }[]; id?: string };

/** Resuelve la ruta que el HTML pone en data-path. */
export function at(cv: Cv, path: string): Ref | null {
  const k = path.split('.');
  const ref = (
    o: Record<string, unknown> | undefined,
    key: string,
    list?: { id: string }[],
    id?: string,
  ): Ref | null =>
    o && typeof o[key] === 'string'
      ? {
          get: () => o[key] as string,
          set: (v) => {
            o[key] = v;
          },
          list,
          id,
        }
      : null;
  if (k[0] === 'header' && k.length === 2) return ref(cv.header, k[1]);
  const s = k[0] === 's' ? cv.sections.find((x) => x.id === k[1]) : undefined;
  if (!s) return null;
  if (k.length === 3 && (k[2] === 'title' || k[2] === 'text')) return ref(s, k[2], cv.sections, s.id);
  if (k[2] === 'l' && k.length === 5)
    return k[4] === 'id'
      ? null
      : ref(
          s.lines.find((x) => x.id === k[3]),
          k[4],
          s.lines,
          k[3],
        );
  const e = k[2] === 'e' ? s.entries.find((x) => x.id === k[3]) : undefined;
  if (!e) return null;
  if (k[4] === 'b' && k.length === 6)
    return ref(
      e.bullets.find((x) => x.id === k[5]),
      'text',
      e.bullets,
      k[5],
    );
  return k.length === 5 && k[4] !== 'id' ? ref(e, k[4], s.entries, k[3]) : null;
}

export function move(list: { id: string }[], id: string, by: number) {
  const i = list.findIndex((x) => x.id === id),
    j = i + by;
  if (i >= 0 && j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
}

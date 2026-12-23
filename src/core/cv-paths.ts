/**
 * Every editable text of a CV has a path, e.g. `header.headline`, `s.<section>.title`,
 * `s.<section>.e.<entry>.b.<bullet>` or `s.<section>.l.<line>.label`.
 * The editor puts the path in `data-path`, and AI suggestions use it to say what to change.
 */
import type { Cv } from './schema.ts';

export type TextRef = {
  get: () => string;
  set: (value: string) => void;
  /** The list that contains the item, so it can be reordered or removed. */
  list?: { id: string }[];
  id?: string;
};

/** Resolves a path to a getter/setter on the CV, or null if the path does not exist. */
export function at(cv: Cv, path: string): TextRef | null {
  const k = path.split('.');
  const ref = (
    obj: Record<string, unknown> | undefined,
    key: string,
    list?: { id: string }[],
    itemId?: string,
  ): TextRef | null =>
    obj && typeof obj[key] === 'string'
      ? {
          get: () => obj[key] as string,
          set: (v) => {
            obj[key] = v;
          },
          list,
          id: itemId,
        }
      : null;

  if (k[0] === 'header' && k.length === 2) return ref(cv.header, k[1]);
  const section = k[0] === 's' ? cv.sections.find((x) => x.id === k[1]) : undefined;
  if (!section) return null;
  if (k.length === 3 && (k[2] === 'title' || k[2] === 'text'))
    return ref(section, k[2], cv.sections, section.id);
  if (k[2] === 'l' && k.length === 5) {
    return k[4] === 'id'
      ? null
      : ref(
          section.lines.find((x) => x.id === k[3]),
          k[4],
          section.lines,
          k[3],
        );
  }
  const entry = k[2] === 'e' ? section.entries.find((x) => x.id === k[3]) : undefined;
  if (!entry) return null;
  if (k[4] === 'b' && k.length === 6) {
    return ref(
      entry.bullets.find((x) => x.id === k[5]),
      'text',
      entry.bullets,
      k[5],
    );
  }
  return k.length === 5 && k[4] !== 'id' ? ref(entry, k[4], section.entries, k[3]) : null;
}

/** Moves the item with `id` up (by < 0) or down (by > 0) in its list. */
export function move(list: { id: string }[], id: string, by: number) {
  const i = list.findIndex((x) => x.id === id);
  const j = i + by;
  if (i >= 0 && j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
}

export type CvText = { path: string; text: string; evidence?: string[] };

/** All non-empty texts of a CV with their path and evidence: what the AI may suggest changes to. */
export function cvTexts(cv: Cv): CvText[] {
  const out: CvText[] = [{ path: 'header.headline', text: cv.header.headline }];
  for (const s of cv.sections) {
    out.push({ path: `s.${s.id}.title`, text: s.title });
    if (s.kind === 'text') out.push({ path: `s.${s.id}.text`, text: s.text });
    for (const l of s.lines) {
      out.push(
        { path: `s.${s.id}.l.${l.id}.label`, text: l.label, evidence: [l.id] },
        { path: `s.${s.id}.l.${l.id}.text`, text: l.text, evidence: [l.id] },
      );
    }
    for (const e of s.entries) {
      out.push(
        { path: `s.${s.id}.e.${e.id}.role`, text: e.role, evidence: [e.id] },
        { path: `s.${s.id}.e.${e.id}.location`, text: e.location, evidence: [e.id] },
      );
      for (const b of e.bullets)
        out.push({ path: `s.${s.id}.e.${e.id}.b.${b.id}`, text: b.text, evidence: b.evidence });
    }
  }
  return out.filter((x) => x.text.trim());
}

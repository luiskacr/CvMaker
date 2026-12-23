import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { UserError } from './files.ts';
import { Letter } from './letter.ts';
import { Cv } from './schema.ts';
import * as db from './store.ts';

/**
 * Biblioteca de documentos con historial al estilo git: cada documento (CV o carta) tiene su versión actual,
 * versiones guardadas con mensaje, y puede ser una rama de otro ("Arquitecto" → "Arquitecto_to_IBM").
 */
export const DocMeta = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(['cv', 'letter']),
  parent: z.string().default(''),
  job: z.string().default(''),
  created: z.string(),
  updated: z.string().default(''),
});
export type DocMeta = z.infer<typeof DocMeta>;
export type DocEntry = DocMeta & { id: string; versions: number; language: string };
export type Version = { id: string; at: string; message: string };
const ID = /^[a-z0-9][a-z0-9_-]{0,60}$/;
const ddir = (person: string, doc: string, ...rest: string[]) => {
  if (!ID.test(doc)) throw new UserError('Documento no válido / Invalid document');
  return db.dir(person, 'docs', doc, ...rest);
};
const parse = (kind: string, v: unknown) => (kind === 'letter' ? Letter.parse(v) : Cv.parse(v));

/** El CV general de antes pasa a ser el documento "General" de la biblioteca (el archivo viejo se conserva). */
export async function migrate(person: string) {
  if (await db.read(ddir(person, 'general', 'meta.yml'))) return;
  const old = await db.read(db.dir(person, 'cv-general.json'));
  if (!old) return;
  const at = new Date().toISOString();
  await db.write(ddir(person, 'general', 'meta.yml'), {
    name: 'General',
    kind: 'cv',
    parent: '',
    job: '',
    created: at,
    updated: at,
  });
  await db.write(ddir(person, 'general', 'doc.json'), Cv.parse(old));
  await commit(person, 'general', 'Versión inicial (CV general)');
}

export async function listDocs(person: string): Promise<DocEntry[]> {
  await migrate(person);
  const out: DocEntry[] = [];
  for (const id of (await readdir(db.dir(person, 'docs')).catch(() => [])).filter((x) => ID.test(x))) {
    const m = DocMeta.safeParse(await db.read(ddir(person, id, 'meta.yml')));
    if (!m.success) continue;
    const doc = (await db.read(ddir(person, id, 'doc.json'))) as { language?: string } | null;
    out.push({
      ...m.data,
      id,
      versions: (await db.list(ddir(person, id, 'versions'))).length,
      language: doc?.language ?? '',
    });
  }
  return out.sort((a, b) => a.created.localeCompare(b.created));
}
export async function readDoc(person: string, id: string) {
  const meta = DocMeta.parse(await db.read(ddir(person, id, 'meta.yml')));
  return {
    id,
    meta,
    doc: parse(meta.kind, await db.read(ddir(person, id, 'doc.json'))),
    base: ddir(person, id),
  };
}
export async function saveDoc(person: string, id: string, raw: unknown) {
  const { meta } = await readDoc(person, id);
  await db.write(ddir(person, id, 'doc.json'), parse(meta.kind, raw));
  await db.write(ddir(person, id, 'meta.yml'), { ...meta, updated: new Date().toISOString() });
}
/** Crea un documento nuevo: vacío, desde el perfil o como rama de otro. */
export async function createDoc(
  person: string,
  o: { name: string; kind: 'cv' | 'letter'; doc: unknown; parent?: string; job?: string; message?: string },
) {
  const name = o.name.trim().slice(0, 80);
  if (!name) throw new UserError('Ponga un nombre / Enter a name');
  const base = db.slug(name, 50).replace(/-/g, '_') || 'documento';
  const id = await db.createDir(db.dir(person, 'docs'), base);
  const at = new Date().toISOString();
  await db.write(ddir(person, id, 'meta.yml'), {
    name,
    kind: o.kind,
    parent: o.parent ?? '',
    job: o.job ?? '',
    created: at,
    updated: at,
  });
  await db.write(ddir(person, id, 'doc.json'), parse(o.kind, o.doc));
  await commit(person, id, o.message ?? 'Creado');
  return id;
}
export async function commit(person: string, id: string, message: string) {
  const doc = await db.read(ddir(person, id, 'doc.json'));
  const v = `${db.stamp()}`;
  await db.write(ddir(person, id, 'versions', `${v}.json`), {
    message: message.trim().slice(0, 200) || 'Versión',
    at: new Date().toISOString(),
    doc,
  });
  return v;
}
export async function versions(person: string, id: string): Promise<Version[]> {
  const out: Version[] = [];
  for (const f of (await db.list(ddir(person, id, 'versions')))
    .filter((x) => x.endsWith('.json'))
    .reverse()) {
    const v = (await db.read(ddir(person, id, 'versions', f))) as { message: string; at: string } | null;
    if (v) out.push({ id: f.slice(0, -5), at: v.at, message: v.message });
  }
  return out;
}
export async function readVersion(person: string, id: string, v: string) {
  if (!/^[\d-]+$/.test(v)) throw new UserError('Versión no válida / Invalid version');
  const r = (await db.read(ddir(person, id, 'versions', `${v}.json`))) as { doc: unknown } | null;
  if (!r) throw new UserError('La versión no existe / Version not found');
  return r.doc;
}
/** Volver a una versión: lo actual se guarda antes como versión, nada se pierde. */
export async function restore(person: string, id: string, v: string) {
  const doc = await readVersion(person, id, v);
  await commit(person, id, 'Antes de restaurar');
  await saveDoc(person, id, doc);
  await commit(person, id, `Restaurada la versión del ${v.slice(0, 8)}`);
}
export async function renameDoc(person: string, id: string, name: string) {
  const { meta } = await readDoc(person, id);
  await db.write(ddir(person, id, 'meta.yml'), { ...meta, name: name.trim().slice(0, 80) || meta.name });
}
export async function trashDoc(person: string, id: string) {
  await db.trash(person, ddir(person, id));
}
export const docDir = (person: string, id: string) => ddir(person, id);
export const isDocId = (id: string) => ID.test(id);

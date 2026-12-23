/**
 * Document library with git-like history. Each document (CV or letter) lives in docs/<doc>/:
 *   meta.yml               name, kind, parent document ("branch of"), related job
 *   doc.json               current version
 *   versions/<stamp>.json  saved versions with a message
 *   exports/               generated files
 *
 * The "general" document mirrors the person's cv-general.json, which Home and jobs use.
 */
import { readdir } from 'node:fs/promises';
import { translator, type Translate } from '../../core/i18n.ts';
import { Cv, DocMeta, Letter, type DocEntry, type DocVersion } from '../../core/schema.ts';
import { NotFoundError, UserError } from '../errors.ts';
import { personFile } from '../storage/people.ts';
import {
  createUniqueDir,
  listFiles,
  moveToTrash,
  personPath,
  readData,
  slug,
  timestamp,
  writeData,
} from '../storage/store.ts';

const DOC_ID = /^[a-z0-9][a-z0-9_-]{0,60}$/;
export const isDocId = (id: string) => DOC_ID.test(id);
export const GENERAL_DOC = 'general';

const docPath = (person: string, doc: string, ...rest: string[]) => {
  if (!isDocId(doc)) throw new UserError('errors.invalidDocument');
  return personPath(person, 'docs', doc, ...rest);
};
const parseContent = (kind: DocMeta['kind'], v: unknown) =>
  kind === 'letter' ? Letter.parse(v) : Cv.parse(v);
const now = () => new Date().toISOString();

/** Older data only had cv-general.json: it becomes the "General" document (the old file is kept). */
async function migrateGeneralCv(person: string) {
  if (await readData(docPath(person, GENERAL_DOC, 'meta.yml'))) return;
  const old = await readData(personFile(person, 'cv'));
  if (!old) return;
  const at = now();
  await writeData(docPath(person, GENERAL_DOC, 'meta.yml'), {
    name: 'General',
    kind: 'cv',
    parent: '',
    job: '',
    created: at,
    updated: at,
  });
  await writeData(docPath(person, GENERAL_DOC, 'doc.json'), Cv.parse(old));
  await commit(person, GENERAL_DOC, 'Initial version (general CV)');
}

export async function listDocs(person: string): Promise<DocEntry[]> {
  await migrateGeneralCv(person);
  const ids = (await readdir(personPath(person, 'docs')).catch(() => [])).filter(isDocId);
  const out: DocEntry[] = [];
  for (const id of ids) {
    const meta = DocMeta.safeParse(await readData(docPath(person, id, 'meta.yml')));
    if (!meta.success) continue;
    const doc = (await readData(docPath(person, id, 'doc.json'))) as { language?: string } | null;
    const versions = (await listFiles(docPath(person, id, 'versions'))).length;
    out.push({ ...meta.data, id, versions, language: doc?.language ?? '' });
  }
  return out.sort((a, b) => a.created.localeCompare(b.created));
}

export async function readDoc(person: string, id: string) {
  const raw = await readData(docPath(person, id, 'meta.yml'));
  if (!raw) throw new NotFoundError('errors.documentNotFound');
  const meta = DocMeta.parse(raw);
  return {
    id,
    meta,
    doc: parseContent(meta.kind, await readData(docPath(person, id, 'doc.json'))),
    base: docPath(person, id),
  };
}
export type LibraryDoc = Awaited<ReturnType<typeof readDoc>>;

/** Saves the current version. The general CV is mirrored to cv-general.json. */
export async function saveDoc(person: string, id: string, content: unknown) {
  const { meta } = await readDoc(person, id);
  const doc = parseContent(meta.kind, content);
  await writeData(docPath(person, id, 'doc.json'), doc);
  await writeData(docPath(person, id, 'meta.yml'), { ...meta, updated: now() });
  if (id === GENERAL_DOC && meta.kind === 'cv') await writeData(personFile(person, 'cv'), doc);
}

/** Creates a document: from the profile, from a job, or as a branch of another document. */
export async function createDoc(
  person: string,
  input: {
    name: string;
    kind: DocMeta['kind'];
    doc: unknown;
    parent?: string;
    job?: string;
    message?: string;
  },
) {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new UserError('errors.enterName');
  const id = await createUniqueDir(
    personPath(person, 'docs'),
    slug(name, 50).replace(/-/g, '_') || 'document',
  );
  const at = now();
  const doc = parseContent(input.kind, input.doc);
  await writeData(docPath(person, id, 'meta.yml'), {
    name,
    kind: input.kind,
    parent: input.parent ?? '',
    job: input.job ?? '',
    created: at,
    updated: at,
  });
  await writeData(docPath(person, id, 'doc.json'), doc);
  await commit(person, id, input.message ?? 'Created');
  if (id === GENERAL_DOC && input.kind === 'cv') await writeData(personFile(person, 'cv'), doc);
  return id;
}

/** Saves a snapshot of the current version with a message. */
export async function commit(person: string, id: string, message: string) {
  const doc = await readData(docPath(person, id, 'doc.json'));
  const version = timestamp();
  await writeData(docPath(person, id, 'versions', `${version}.json`), {
    message: message.trim().slice(0, 200) || 'Version',
    at: now(),
    doc,
  });
  return version;
}

export async function listVersions(person: string, id: string): Promise<DocVersion[]> {
  const files = (await listFiles(docPath(person, id, 'versions')))
    .filter((x) => x.endsWith('.json'))
    .reverse();
  const out: DocVersion[] = [];
  for (const f of files) {
    const v = (await readData(docPath(person, id, 'versions', f))) as { message: string; at: string } | null;
    if (v) out.push({ id: f.slice(0, -5), at: v.at, message: v.message });
  }
  return out;
}

export async function readVersion(person: string, id: string, version: string) {
  if (!/^[\d-]+$/.test(version)) throw new UserError('errors.invalidVersion');
  const v = (await readData(docPath(person, id, 'versions', `${version}.json`))) as { doc: unknown } | null;
  if (!v) throw new NotFoundError('errors.versionNotFound');
  return v.doc;
}

/** Goes back to a version. The current one is saved first, so nothing is lost. */
export async function restore(person: string, id: string, version: string, t: Translate = translator('en')) {
  const doc = await readVersion(person, id, version);
  await commit(person, id, t('library.beforeRestoring'));
  await saveDoc(person, id, doc);
  const day = version.slice(0, 8);
  await commit(person, id, t('library.restoredVersionFrom', { day }));
  return readDoc(person, id);
}

export async function renameDoc(person: string, id: string, name: string) {
  const { meta } = await readDoc(person, id);
  await writeData(docPath(person, id, 'meta.yml'), { ...meta, name: name.trim().slice(0, 80) || meta.name });
}

export async function trashDoc(person: string, id: string) {
  await moveToTrash(person, docPath(person, id));
}

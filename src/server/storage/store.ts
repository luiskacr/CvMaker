/**
 * File storage. The data folder is the only source of truth: plain YAML, JSON and Markdown files that
 * the person (or an agent working in the folder) can read. There is no database.
 *
 *   <data>/people/<person>/...   one folder per person
 *   <data>/agent-token           key for local agents to propose jobs
 *
 * The data folder is CVMAKER_DATA, or ./data next to the app.
 */
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { PERSON_ID } from '../../core/schema.ts';
import { UserError } from '../errors.ts';

/** Resolved on each call so tests can point CVMAKER_DATA at a temporary folder. */
export const dataDir = () =>
  path.resolve(/* turbopackIgnore: true */ process.env.CVMAKER_DATA ?? path.join(process.cwd(), 'data'));
const peopleDir = () => path.join(dataDir(), 'people');

/** Valid ids for people, jobs, companies and other folders: lowercase slug. */
export const SAFE_ID = PERSON_ID;
const isMissing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';

/** Path inside a person's folder. Rejects unsafe ids and `..` so a request cannot leave the folder. */
export function personPath(person: string, ...rest: string[]) {
  if (!SAFE_ID.test(person) || rest.some((r) => r.split(/[\\/]/).includes('..'))) {
    throw new UserError('errors.invalidPath');
  }
  return path.join(peopleDir(), person, ...rest);
}

export async function listPeople(): Promise<string[]> {
  try {
    const entries = await readdir(peopleDir(), { withFileTypes: true });
    return entries.filter((d) => d.isDirectory() && SAFE_ID.test(d.name)).map((d) => d.name);
  } catch (e) {
    if (isMissing(e)) return [];
    throw e;
  }
}

/** "José Pérez" → "jose-perez". */
export const slug = (t: string, max = 40) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, max)
    .replace(/-$/, '');

/** Creates a new folder named `base`, or `base-2`, `base-3`... if it exists. Never reuses a folder. */
export async function createUniqueDir(parent: string, base: string): Promise<string> {
  await mkdir(parent, { recursive: true });
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    try {
      await mkdir(path.join(parent, name));
      return name;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
}

export const createPerson = (name: string) => createUniqueDir(peopleDir(), slug(name) || 'person');

/** File contents, or null if the file does not exist. */
export async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
}

/** Parsed .json or .yml file, or null if it does not exist. */
export async function readData(file: string): Promise<unknown> {
  const t = await readText(file);
  if (t === null) return null;
  try {
    return file.endsWith('.json') ? JSON.parse(t) : parse(t);
  } catch {
    throw new UserError('errors.brokenFile', { file: path.basename(file) });
  }
}

/** Reads and validates a file; null if it is missing or does not match the schema. */
export async function readOptional<T>(
  file: string,
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
): Promise<T | null> {
  const raw = await readData(file);
  if (raw === null) return null;
  const r = schema.safeParse(raw);
  return r.success ? r.data! : null;
}

/**
 * Atomic write: writes a temporary file and renames it, so a crash never leaves a half-written file.
 * Strings and bytes are written as they are; objects as JSON or YAML depending on the extension.
 */
export async function writeData(file: string, value: unknown) {
  // Personal data: folders and files only for this account (POSIX; Windows keeps the user's own folder ACL).
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${randomUUID()}.tmp`;
  const content =
    typeof value === 'string' || value instanceof Uint8Array
      ? value
      : file.endsWith('.json')
        ? JSON.stringify(value, null, 2)
        : stringify(value);
  await writeFile(tmp, content, { mode: 0o600 });
  await rename(tmp, file);
}

/** Sortable timestamp for file names: 20261222-153045-123. */
export const timestamp = () =>
  new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);

/** File names in a folder, sorted, without temporary files. Empty if the folder does not exist. */
export async function listFiles(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).filter((f) => !f.endsWith('.tmp') && f !== '.DS_Store').sort();
  } catch (e) {
    if (isMissing(e)) return [];
    throw e;
  }
}

/**
 * Copies a file into history/ next to it before it changes.
 * With `minutes`, it skips the copy if the last one is more recent (used while autosaving).
 */
export async function backupFile(file: string, minutes = 0) {
  const folder = path.join(path.dirname(file), 'history');
  const name = path.basename(file);
  if (minutes) {
    const last = (await listFiles(folder)).filter((f) => f.endsWith(name)).pop();
    if (last && Date.now() - (await stat(path.join(folder, last))).mtimeMs < minutes * 60e3) return;
  }
  await mkdir(folder, { recursive: true });
  try {
    await copyFile(file, path.join(folder, `${timestamp()}-${name}`));
  } catch (e) {
    if (!isMissing(e)) throw e;
  }
}

export const removeFile = (file: string) => rm(file, { force: true });

/**
 * Deleting a person moves their whole folder to <data>/trash/people/, outside the profile list, so it can
 * be recovered by moving it back. Returns where it went.
 */
export async function movePersonToTrash(person: string): Promise<string> {
  const from = personPath(person);
  const to = path.join(dataDir(), 'trash', 'people', `${timestamp()}-${person}`);
  await mkdir(path.dirname(to), { recursive: true });
  await rename(from, to);
  return to;
}

/** Nothing is really deleted: folders go to the person's trash/. */
export async function moveToTrash(person: string, folder: string) {
  await mkdir(personPath(person, 'trash'), { recursive: true });
  await rename(folder, personPath(person, 'trash', `${timestamp()}-${path.basename(folder)}`));
}

/** Local key that lets agents on this computer propose jobs. It only grants access to the inbox. */
export async function agentToken(renew = false): Promise<string> {
  const file = path.join(dataDir(), 'agent-token');
  if (!renew) {
    const existing = (await readText(file))?.trim();
    if (existing) return existing;
  }
  const token = `cvm_${randomUUID().replaceAll('-', '')}`;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, token, { mode: 0o600 });
  return token;
}

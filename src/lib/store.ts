import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { UserError } from './files.ts';

const ROOT = path.join(
  /* turbopackIgnore: true */ process.env.CVMAKER_DATA ?? path.join(process.cwd(), 'data'),
  'people',
);
/** Carpeta de datos (contiene people/, backups/ y agent-token). */
export const DATA = path.dirname(ROOT);
export const SAFE = /^[a-z0-9][a-z0-9-]{0,60}$/;
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';

export function dir(person: string, ...rest: string[]) {
  if (!SAFE.test(person) || rest.some((r) => r.split(/[\\/]/).includes('..')))
    throw new UserError('Ruta no válida / Invalid path');
  return path.join(ROOT, person, ...rest);
}
export async function people(): Promise<string[]> {
  try {
    return (await readdir(ROOT, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && SAFE.test(d.name))
      .map((d) => d.name);
  } catch (e) {
    if (missing(e)) return [];
    throw e;
  }
}
export const slug = (t: string, n = 40) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, n)
    .replace(/-$/, '');
/** Crea una carpeta nueva sin pisar otra con el mismo nombre. */
export async function createDir(parent: string, base: string): Promise<string> {
  await mkdir(parent, { recursive: true });
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    try {
      await mkdir(path.join(parent, id));
      return id;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
}
export const createPerson = (name: string) => createDir(ROOT, slug(name) || 'persona');
export async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if (missing(e)) return null;
    throw e;
  }
}
export async function read(file: string): Promise<unknown> {
  const t = await readText(file);
  if (t === null) return null;
  try {
    return file.endsWith('.json') ? JSON.parse(t) : parse(t);
  } catch {
    throw new UserError(`Archivo dañado / Broken file: ${path.basename(file)}`);
  }
}
/** Escritura atómica: un cierre inesperado no deja el archivo a medias. */
export async function write(file: string, v: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(
    tmp,
    typeof v === 'string' || v instanceof Uint8Array
      ? v
      : file.endsWith('.json')
        ? JSON.stringify(v, null, 2)
        : stringify(v),
  );
  await rename(tmp, file);
}
export const stamp = () =>
  new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);
/** Copia de seguridad. Con guardado automático, como máximo una cada `minutes`. */
export async function backup(file: string, minutes = 0) {
  const folder = path.join(path.dirname(file), 'history'),
    name = path.basename(file);
  if (minutes) {
    const last = (await list(folder)).filter((f) => f.endsWith(name)).pop();
    if (last && Date.now() - (await stat(path.join(folder, last))).mtimeMs < minutes * 60e3) return;
  }
  await mkdir(folder, { recursive: true });
  try {
    await copyFile(file, path.join(folder, `${stamp()}-${name}`));
  } catch (e) {
    if (!missing(e)) throw e;
  }
}
export async function list(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).filter((f) => !f.endsWith('.tmp') && f !== '.DS_Store').sort();
  } catch (e) {
    if (missing(e)) return [];
    throw e;
  }
}
export const remove = (file: string) => rm(file, { force: true });
/** Clave local para que agentes en este equipo propongan vacantes. Solo da acceso a la bandeja. */
export async function agentToken(renew = false): Promise<string> {
  const file = path.join(path.dirname(ROOT), 'agent-token');
  if (!renew) {
    const t = (await readText(file))?.trim();
    if (t) return t;
  }
  const t = `cvm_${randomUUID().replaceAll('-', '')}`;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, t, { mode: 0o600 });
  return t;
}
/** Nada se borra de verdad: va a la papelera de la persona. */
export async function trash(person: string, folder: string) {
  await mkdir(dir(person, 'trash'), { recursive: true });
  await rename(folder, dir(person, 'trash', `${stamp()}-${path.basename(folder)}`));
}

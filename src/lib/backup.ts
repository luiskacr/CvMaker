import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { UserError } from './files.ts';
import * as db from './store.ts';

const BACKUPS = () => path.join(db.DATA, 'backups');
const KEEP = 14;

async function walk(dir: string, rel = ''): Promise<[string, string][]> {
  const out: [string, string][] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (e.name.endsWith('.tmp') || e.name === '.DS_Store') continue;
    const abs = path.join(dir, e.name),
      r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(abs, r)));
    else out.push([r, abs]);
  }
  return out;
}

/** Un .zip con people/<id>/… de una persona o de todas. No incluye la clave de agentes ni las copias. */
export async function exportZip(only?: string): Promise<Uint8Array> {
  const ids = only ? [only] : await db.people();
  const files: Record<string, Uint8Array> = {
    'cvmaker.json': new TextEncoder().encode(
      JSON.stringify({ app: 'cvmaker', format: 1, exported: new Date().toISOString(), people: ids }, null, 2),
    ),
  };
  for (const id of ids)
    for (const [rel, abs] of await walk(db.dir(id)))
      files[`people/${id}/${rel}`] = new Uint8Array(await readFile(abs));
  return zipSync(files, { level: 6 });
}

/** Importa un .zip exportado. Si la persona ya existe, entra como copia nueva: nunca pisa datos. */
export async function importZip(data: Uint8Array): Promise<{ id: string; from: string }[]> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data);
  } catch {
    throw new UserError('El archivo no es un .zip válido / Not a valid .zip');
  }
  if (!files['cvmaker.json']) throw new UserError('No es una exportación de CvMaker / Not a CvMaker export');
  const total = Object.values(files).reduce((a, f) => a + f.length, 0);
  if (total > 1e9) throw new UserError('Exportación demasiado grande / Export too large');
  const groups = new Map<string, [string, Uint8Array][]>();
  for (const [name, content] of Object.entries(files)) {
    const m = /^people\/([a-z0-9][a-z0-9-]{0,60})\/(.+)$/.exec(name);
    if (!m || name.endsWith('/')) continue;
    if (m[2].split('/').some((p) => p === '..' || p === '' || p.startsWith('.')))
      throw new UserError(`Ruta no válida en el archivo / Invalid path: ${name}`);
    groups.set(m[1], [...(groups.get(m[1]) ?? []), [m[2], content]]);
  }
  if (!groups.size) throw new UserError('El archivo no trae perfiles / No profiles in the file');
  const existing = new Set(await db.people()),
    out: { id: string; from: string }[] = [];
  for (const [from, list] of groups) {
    if (!list.some(([r]) => r === 'config.yml')) continue;
    const id = existing.has(from)
      ? await db.createDir(path.join(db.DATA, 'people'), `${from}-importado`)
      : await db.createDir(path.join(db.DATA, 'people'), from);
    for (const [rel, content] of list) {
      const abs = db.dir(id, ...rel.split('/'));
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, content);
    }
    out.push({ id, from });
  }
  return out;
}

export async function listBackups(): Promise<{ name: string; size: number; at: string }[]> {
  const names = (await readdir(BACKUPS()).catch(() => []))
    .filter((n) => /^cvmaker-[\d-]+\.zip$/.test(n))
    .sort()
    .reverse();
  return Promise.all(
    names.map(async (name) => {
      const s = await stat(path.join(BACKUPS(), name));
      return { name, size: s.size, at: s.mtime.toISOString() };
    }),
  );
}
export async function backupNow(): Promise<string> {
  if (!(await db.people()).length) return '';
  await mkdir(BACKUPS(), { recursive: true });
  const name = `cvmaker-${db.stamp()}.zip`;
  await writeFile(path.join(BACKUPS(), name), await exportZip());
  for (const old of (await listBackups()).slice(KEEP))
    await rm(path.join(BACKUPS(), old.name), { force: true });
  return name;
}
/** Copia diaria: solo si la última tiene más de 20 horas. */
export async function dailyBackup() {
  const last = (await listBackups())[0];
  if (!last || Date.now() - new Date(last.at).getTime() > 20 * 3600e3) await backupNow();
}
export const backupFile = (name: string) => {
  if (!/^cvmaker-[\d-]+\.zip$/.test(name)) throw new UserError('Copia no válida / Invalid backup');
  return path.join(BACKUPS(), name);
};

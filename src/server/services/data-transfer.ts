/** Export and import of the data folder, as .zip files. */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { UserError } from '../errors.ts';
import { createUniqueDir, dataDir, listPeople, personPath, SAFE_ID } from '../storage/store.ts';

const MAX_IMPORT_BYTES = 1e9;
const MAX_FILE_BYTES = 100e6;
/** Largest .zip accepted (compressed). */
export const MAX_ZIP_BYTES = 500e6;

async function walk(dir: string, rel = ''): Promise<[relative: string, absolute: string][]> {
  const out: [string, string][] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (e.name.endsWith('.tmp') || e.name === '.DS_Store') continue;
    const abs = path.join(dir, e.name);
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(abs, r)));
    else out.push([r, abs]);
  }
  return out;
}

/** A .zip with people/<id>/... for one person or everyone. Never includes the agent key. */
export async function exportZip(only?: string): Promise<Uint8Array> {
  if (only && !SAFE_ID.test(only)) throw new UserError('errors.invalidPerson');
  const ids = only ? [only] : await listPeople();
  const manifest = { app: 'cvmaker', format: 1, exported: new Date().toISOString(), people: ids };
  const files: Record<string, Uint8Array> = {
    'cvmaker.json': new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  };
  for (const id of ids) {
    for (const [rel, abs] of await walk(personPath(id)))
      files[`people/${id}/${rel}`] = new Uint8Array(await readFile(abs));
  }
  return zipSync(files, { level: 6 });
}

/** Imports an exported .zip. A person who already exists comes in as a new copy: data is never overwritten. */
export async function importZip(data: Uint8Array): Promise<{ id: string; from: string }[]> {
  let files: Record<string, Uint8Array>;
  // Sizes are checked before anything is decompressed, so a "zip bomb" cannot fill the memory. Pending AI
  // tasks and their results are not imported: a crafted file could plant instructions for connected apps.
  let total = 0;
  let tooLarge = false;
  try {
    files = unzipSync(data, {
      filter: (f) => {
        total += f.originalSize;
        if (total > MAX_IMPORT_BYTES || f.originalSize > MAX_FILE_BYTES) tooLarge = true;
        return !tooLarge && !/\/(tasks|results)\//.test(f.name);
      },
    });
  } catch {
    throw new UserError('errors.notZip');
  }
  if (tooLarge) throw new UserError('errors.exportTooLarge');
  if (!files['cvmaker.json']) throw new UserError('errors.notExport');

  const byPerson = new Map<string, [string, Uint8Array][]>();
  for (const [name, content] of Object.entries(files)) {
    const m = /^people\/([a-z0-9][a-z0-9-]{0,60})\/(.+)$/.exec(name);
    if (!m || name.endsWith('/')) continue;
    if (m[2].split('/').some((p) => p === '..' || p === '' || p.startsWith('.'))) {
      throw new UserError('errors.invalidZipPath', { name });
    }
    byPerson.set(m[1], [...(byPerson.get(m[1]) ?? []), [m[2], content]]);
  }
  if (!byPerson.size) throw new UserError('errors.noProfiles');

  const existing = new Set(await listPeople());
  const out: { id: string; from: string }[] = [];
  for (const [from, list] of byPerson) {
    if (!list.some(([rel]) => rel === 'config.yml')) continue;
    const id = await createUniqueDir(
      path.join(dataDir(), 'people'),
      existing.has(from) ? `${from}-imported` : from,
    );
    for (const [rel, content] of list) {
      const abs = personPath(id, ...rel.split('/'));
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, content);
    }
    out.push({ id, from });
  }
  return out;
}

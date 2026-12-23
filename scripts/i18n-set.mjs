#!/usr/bin/env node
// Adds, changes or removes translation keys in every locale file, keeping them sorted.
//   node scripts/i18n-set.mjs set ns.key "Spanish text" "English text"
//   node scripts/i18n-set.mjs remove ns.key
// Languages other than es/en get the English text until someone translates it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '..', 'src', 'locales');
const [command, key, es, en] = process.argv.slice(2);
const [ns, name] = key?.split(/\.(.+)/) ?? [];
if (
  !['set', 'remove'].includes(command) ||
  !ns ||
  !name ||
  (command === 'set' && (es === undefined || en === undefined))
) {
  console.error('Usage: i18n-set.mjs set ns.key "es" "en" | remove ns.key');
  process.exit(1);
}
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const lang = file.slice(0, -5);
  const data = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
  if (command === 'remove') delete data[ns]?.[name];
  else data[ns] = { ...data[ns], [name]: lang === 'es' ? es : en };
  if (data[ns])
    data[ns] = Object.fromEntries(Object.entries(data[ns]).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path.join(dir, file), JSON.stringify(data, null, 2) + '\n');
}

'use client';
import type { T } from './api.ts';
import { Field } from './kit.tsx';

export type ConfigValue = { name: string; uiLanguage: string; cvLanguage: string; market: string };
export function ConfigFields({ v, set, t }: { v: ConfigValue; set: (v: ConfigValue) => void; t: T }) {
  const sel = (k: keyof ConfigValue, label: string, o: [string, string][], hint?: string) => <Field label={label} hint={hint}><select className="input" value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })}>{o.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Field>;
  const langs: [string, string][] = [['es', 'Español'], ['en', 'English']];
  return <div className="stack">
    <Field label={t('Nombre', 'Name')} error={v.name.trim() ? undefined : t('Escriba un nombre', 'Enter a name')}><input className="input" value={v.name} maxLength={100} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
    <div className="grid">
      {sel('uiLanguage', t('Idioma de la app', 'App language'), langs)}
      {sel('cvLanguage', t('Idioma del CV', 'CV language'), langs)}
      {sel('market', t('Dónde busca trabajo', 'Where you are looking'), [['cr', 'Costa Rica'], ['us', t('EE. UU., remoto', 'US, remote')], ['eu', t('Europa, remoto', 'Europe, remote')]])}
    </div>
  </div>;
}

'use client';
import { Check } from 'lucide-react';
import { MARKETS } from '../lib/markets.ts';
import type { T } from './api.ts';
import { Field } from './kit.tsx';

export type ConfigValue = {
  name: string;
  uiLanguage: string;
  cvLanguage: string;
  market: string;
  markets: string[];
};
export function ConfigFields({ v, set, t }: { v: ConfigValue; set: (v: ConfigValue) => void; t: T }) {
  const sel = (k: 'uiLanguage' | 'cvLanguage', label: string, o: [string, string][]) => (
    <Field label={label}>
      <select className="input" value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })}>
        {o.map(([a, b]) => (
          <option key={a} value={a}>
            {b}
          </option>
        ))}
      </select>
    </Field>
  );
  const langs: [string, string][] = [
    ['es', 'Español'],
    ['en', 'English'],
  ];
  const markets = v.markets?.length ? v.markets : [v.market || 'cr'];
  const toggle = (id: string) => {
    const next = markets.includes(id) ? markets.filter((x) => x !== id) : [...markets, id];
    if (next.length) set({ ...v, markets: next, market: next[0] });
  };
  return (
    <div className="stack">
      <Field
        label={t('Nombre', 'Name')}
        error={v.name.trim() ? undefined : t('Escriba un nombre', 'Enter a name')}
      >
        <input
          className="input"
          value={v.name}
          maxLength={100}
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      </Field>
      <div className="grid">
        {sel('uiLanguage', t('Idioma de la app', 'App language'), langs)}
        {sel('cvLanguage', t('Idioma del CV', 'CV language'), langs)}
      </div>
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 500, marginBottom: 6 }}>
          {t('Dónde busca trabajo', 'Where you are looking')}{' '}
          <span className="muted">
            ·{' '}
            {t(
              'puede elegir varios; el primero es el principal',
              'choose several; the first is the main one',
            )}
          </span>
        </legend>
        <div className="chips">
          {MARKETS.map((m) => {
            const on = markets.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={`btn sm ${on ? 'primary' : 'secondary'}`}
                aria-pressed={on}
                onClick={() => toggle(m.id)}
              >
                {on && <Check aria-hidden />}
                {t(m.es, m.en)}
                {on && markets[0] === m.id && markets.length > 1 ? ` · ${t('principal', 'main')}` : ''}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

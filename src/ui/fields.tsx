'use client';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { languageInfo, LANGUAGES } from '../core/i18n.ts';
import { marketName } from '../core/markets.ts';
import { useMarkets } from './markets.ts';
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
  const [touched, setTouched] = useState(false);
  const { markets: catalog } = useMarkets();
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
  // Every language with a locale file in src/locales, by its own name.
  const langs: [string, string][] = LANGUAGES.map((l) => [l, languageInfo(l).name]);
  const markets = v.markets?.length ? v.markets : v.market ? [v.market] : [];
  const toggle = (id: string) => {
    const next = markets.includes(id) ? markets.filter((x) => x !== id) : [...markets, id];
    if (next.length) set({ ...v, markets: next, market: next[0] });
  };
  return (
    <div className="stack">
      <Field label={t('common.name')} error={touched && !v.name.trim() ? t('fields.enterAName') : undefined}>
        <input
          className="input"
          value={v.name}
          maxLength={100}
          onChange={(e) => set({ ...v, name: e.target.value })}
          onBlur={() => setTouched(true)}
        />
      </Field>
      <div className="grid">
        {sel('uiLanguage', t('fields.appLanguage'), langs)}
        {sel('cvLanguage', t('common.cvLanguage'), langs)}
      </div>
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="small" style={{ fontWeight: 500, marginBottom: 6 }}>
          {t('fields.whereYouAreLooking')}{' '}
          <span className="muted">· {t('fields.chooseSeveralTheFirstIsThe')}</span>
        </legend>
        <div className="chips">
          {(catalog ?? []).map((m) => {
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
                {marketName(m, v.uiLanguage)}
                {on && markets[0] === m.id && markets.length > 1 ? ` · ${t('fields.main')}` : ''}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

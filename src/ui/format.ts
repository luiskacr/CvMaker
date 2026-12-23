/** Formatting helpers for the interface. */
import { DEFAULT_LANG, isLanguage, languageInfo, type Message, type Translate } from '../core/i18n.ts';
import type { Stage } from '../core/schema.ts';

type T = Translate;

/** Same rule as the server's slug: company names become the file name of the company record. */
export const companySlug = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
    .replace(/-$/, '');
/** Local date as YYYY-MM-DD. */
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd(new Date());
export const daysSince = (iso: string) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : 0;
export const stageLabel = (s: Stage, t: T) =>
  ({
    saved: t('format.saved'),
    applied: t('format.applied'),
    in_process: t('common.inProcess'),
    offer: t('common.offer'),
    closed: t('common.closed'),
  })[s];
export const stageTone = (s: Stage) =>
  ({ saved: '', applied: 'info', in_process: 'primary', offer: 'success', closed: '' })[s];
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join('');
/** "linkedin-20261209-1530.md" → "LinkedIn · Dec 9, 2026, 3:30 PM". */
export const sourceName = (f: string, t: T, lang: string) => {
  const m = /^(\w+)-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(f);
  if (!m) return f;
  const date = new Date(Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6]));
  return `${m[1] === 'linkedin' ? 'LinkedIn' : t('format.cvOrText')} · ${date.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}`;
};
/** Short local date. A date without time (YYYY-MM-DD) is a calendar day, not UTC midnight. */
export const fmtDate = (iso: string, lang: string) => {
  if (!iso) return '';
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(iso);
  return date.toLocaleDateString(languageInfo(lang).locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/** The first of the browser's preferred languages that has a locale file, or the default. */
export function browserLanguage(): string {
  if (typeof navigator === 'undefined') return DEFAULT_LANG;
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.split('-')[0];
    if (isLanguage(tag)) return tag;
    if (isLanguage(base)) return base;
  }
  return DEFAULT_LANG;
}

/**
 * Every ISO 4217 currency the browser knows, named in the interface language. The person's market
 * currencies and the current value come first.
 */
export function currencyOptions(lang: string, first: string[] = []): [string, string][] {
  const names = new Intl.DisplayNames([languageInfo(lang).locale], { type: 'currency' });
  const all =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('currency') : ['USD', 'EUR'];
  const codes = [...new Set([...first.filter(Boolean), ...all])];
  return codes.map((code) => [code, `${code} · ${names.of(code) ?? code}`]);
}

/** A language's name in the interface language ("inglés", "English", "anglais"...). */
export function languageLabel(code: string, uiLang: string): string {
  try {
    return new Intl.DisplayNames([languageInfo(uiLang).locale], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Text of a message from the API. Plain strings (results saved by old versions) are shown as they are. */
export const say = (t: Translate, m: Message | string) => (typeof m === 'string' ? m : t(m.key, m.params));

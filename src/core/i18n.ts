/**
 * Translations. Every text the person sees lives in src/locales/<lang>.json, grouped by namespace:
 *
 *   { "meta": { "name": "Español", ... }, "jobPage": { "analyzeJob": "Analizar vacante" }, ... }
 *
 * Code refers to texts by key: `t('jobPage.analyzeJob')`, with `{name}` placeholders filled from params:
 * `t('calendar.applyAgain', { company })`. A key missing in a language falls back to English.
 *
 * To add a language: copy en.json to <code>.json, translate it, and register it in LOCALES below.
 */
import en from '../locales/en.json' with { type: 'json' };
import es from '../locales/es.json' with { type: 'json' };

type Messages = typeof en;
type Namespace = {
  [N in keyof Messages]: Messages[N] extends Record<string, string> ? N : never;
}[keyof Messages];
/** Every valid key, checked by TypeScript: "namespace.key". */
export type MessageKey = { [N in Namespace]: `${N & string}.${keyof Messages[N] & string}` }[Namespace];
export type Params = Record<string, string | number>;

/** Registered languages. The first is the default and the fallback for missing keys. */
const LOCALES: Record<string, Partial<Record<keyof Messages, Record<string, string>>>> = { en, es };
export const DEFAULT_LANG = 'en';
export const LANGUAGES = Object.keys(LOCALES);
export type Lang = string;

export const isLanguage = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(LOCALES, v);

/** Native name, English name (used in prompts) and BCP 47 locale (used for dates and numbers). */
export function languageInfo(lang: Lang): { name: string; englishName: string; locale: string } {
  const meta = (LOCALES[lang] ?? LOCALES[DEFAULT_LANG]).meta ?? en.meta;
  return { name: meta.name, englishName: meta.englishName, locale: meta.locale };
}

function lookup(lang: Lang, key: string): string | undefined {
  if (typeof key !== 'string') return undefined;
  const dot = key.indexOf('.');
  const ns = key.slice(0, dot) as keyof Messages;
  return LOCALES[lang]?.[ns]?.[key.slice(dot + 1)];
}

export const format = (text: string, params?: Params) =>
  params
    ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m))
    : text;

/** The text for a key in a language, with placeholders filled. */
export type Translate = (key: MessageKey, params?: Params) => string;

const translators = new Map<Lang, Translate>();
/** The translate function of a language. The same function every time, so React effects can depend on it. */
export function translator(lang: Lang): Translate {
  let t = translators.get(lang);
  if (!t) {
    t = (key, params) => format(lookup(lang, key) ?? lookup(DEFAULT_LANG, key) ?? String(key ?? ''), params);
    translators.set(lang, t);
  }
  return t;
}

/** A text to show later, in whatever language the reader uses. Core logic returns these instead of strings. */
export type Message = { key: MessageKey; params?: Params };
export const message = (key: MessageKey, params?: Params): Message => (params ? { key, params } : { key });

/** An error whose message is a translation key, translated where it is shown. */
export class LocalizedError extends Error {
  readonly key: MessageKey;
  readonly params?: Params;
  constructor(key: MessageKey, params?: Params) {
    super(format(lookup(DEFAULT_LANG, key) ?? key, params));
    this.name = 'LocalizedError';
    this.key = key;
    this.params = params;
  }
}

/** Every key of the default language, for tests that check other languages are complete. */
export const allKeys = (lang: Lang = DEFAULT_LANG): string[] =>
  Object.entries(LOCALES[lang] ?? {}).flatMap(([ns, entries]) =>
    Object.keys(entries ?? {}).map((k) => `${ns}.${k}`),
  );

/**
 * Results saved by versions before translation keys stored warnings as bilingual text
 * ("Sin evidencia / No evidence"). This turns the known ones into messages; unknown text is kept as is.
 */
const LEGACY: [RegExp, MessageKey, string?][] = [
  [/^Sin evidencia \/ No evidence$/, 'warnings.noEvidence'],
  [/^Evidencia inexistente \/ Unknown evidence: (.*)$/, 'warnings.unknownEvidence', 'ids'],
  [/^Cifras sin respaldo \/ Unsupported numbers: (.*)$/, 'warnings.unsupportedNumbers', 'numbers'],
  [
    /^Cifras que no están en sus datos \/ Numbers not in your data: (.*)$/,
    'warnings.salaryNumbers',
    'numbers',
  ],
  [/^El texto ya cambió \/ The text has changed$/, 'warnings.textChanged'],
];
export function upgradeMessage(value: unknown): Message | string {
  if (value && typeof value === 'object' && typeof (value as Message).key === 'string')
    return value as Message;
  const text = String(value ?? '');
  for (const [pattern, key, param] of LEGACY) {
    const m = pattern.exec(text);
    if (m) return param ? message(key, { [param]: m[1] }) : message(key);
  }
  return text;
}

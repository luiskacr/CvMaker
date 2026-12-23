/**
 * Markets: countries or regions where a person looks for work, each with its job sites.
 *
 * The catalog is data, not code: one JSON file per market in /markets (bundled), plus the markets the
 * person adds or edits from the app, stored in <data folder>/markets. See markets/README.md.
 */
import { z } from 'zod';
import { DEFAULT_LANG, type Lang } from './i18n.ts';
import { HolidayRule } from './holidays.ts';
import { MARKET_ID } from './schema.ts';

/** A text in several languages ({ "en": "...", "es": "..." }) or a single text for every language. */
const LocalizedText = z.union([z.string(), z.record(z.string(), z.string())]);
export type LocalizedText = z.infer<typeof LocalizedText>;

export const SITE_KINDS = ['general', 'tech', 'remote', 'gov', 'startup', 'multinational'] as const;

export const JobSite = z.object({
  name: z.string().trim().min(1).max(80),
  url: z
    .string()
    .url()
    .refine((u) => /^https?:\/\//.test(u), 'http(s) only'),
  kind: z.enum(SITE_KINDS).default('general'),
  note: LocalizedText.default(''),
  /** Search link with {query} and {place}. Without it, a web search limited to the site is used. */
  searchUrl: z.string().default(''),
});
export type JobSite = z.infer<typeof JobSite>;

export const Market = z.object({
  id: z.string().regex(MARKET_ID),
  name: LocalizedText,
  /** Location text for job searches ("Costa Rica", "Deutschland", "Remote"). */
  place: z.string().default(''),
  /** ISO 3166-1 alpha-2 code, for job APIs that filter by country. Empty for regions. */
  country: z
    .string()
    .regex(/^([A-Z]{2})?$/)
    .default(''),
  /** ISO 4217 code used by default for salaries in this market. */
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default('USD'),
  paper: z.enum(['Letter', 'A4']).default('Letter'),
  /** CV template suggested for this market (see core/templates.ts). */
  cvTemplate: z.string().default('harvard'),
  sites: z.array(JobSite).default([]),
  /** Public holidays, as rules (see core/holidays.ts). Used by the calendar and to count business days. */
  holidays: z.array(HolidayRule).default([]),
});
export type Market = z.infer<typeof Market>;
/** A market as the API returns it: `custom` if the person created or changed it. */
export type MarketEntry = Market & { custom: boolean };

/** The text for a language, falling back to English, then to any available text. */
export function localized(text: LocalizedText | undefined, lang: Lang): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[lang] ?? text[DEFAULT_LANG] ?? Object.values(text)[0] ?? '';
}

export const marketName = (m: Pick<Market, 'name' | 'id'>, lang: Lang) => localized(m.name, lang) || m.id;

/** A market that is referenced but no longer exists (for example, a deleted custom one). */
export const unknownMarket = (id: string): Market => Market.parse({ id, name: id });

/** Link to search a site: its own search URL if it has one, otherwise a web search limited to the site. */
export function siteSearchUrl(site: JobSite, query: string, market: Pick<Market, 'place'>): string {
  if (site.searchUrl) {
    return site.searchUrl
      .replace('{query}', encodeURIComponent(query))
      .replace('{place}', encodeURIComponent(market.place));
  }
  const host = new URL(site.url).hostname.replace(/^www\./, '');
  return `https://www.google.com/search?q=${encodeURIComponent(`site:${host} ${query}`)}`;
}

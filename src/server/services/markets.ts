/**
 * Market catalog: the bundled markets (/markets/*.json) plus the ones the person adds or edits,
 * stored in <data folder>/markets/<id>.json. A custom file with the same id replaces the bundled one.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { languageInfo, type Lang } from '../../core/i18n.ts';
import { Market, marketName, unknownMarket, type MarketEntry } from '../../core/markets.ts';
import { MARKET_ID } from '../../core/schema.ts';
import { NotFoundError, UserError } from '../errors.ts';
import { dataDir, removeFile, writeData } from '../storage/store.ts';

export const bundledMarketsDir = () =>
  path.resolve(
    /* turbopackIgnore: true */ process.env.CVMAKER_MARKETS ?? path.join(process.cwd(), 'markets'),
  );
const customDir = () => path.join(dataDir(), 'markets');

function readDir(dir: string): Market[] {
  let names: string[];
  try {
    names = readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    try {
      return [Market.parse(JSON.parse(readFileSync(path.join(dir, name), 'utf8')))];
    } catch (e) {
      console.error(`[markets] ignoring ${name}: ${(e as Error).message}`);
      return [];
    }
  });
}

/** Every market, sorted by name in the given language. Read on each call so edits apply immediately. */
export function listMarkets(lang: Lang = 'en'): MarketEntry[] {
  const byId = new Map<string, MarketEntry>();
  for (const m of readDir(bundledMarketsDir())) byId.set(m.id, { ...m, custom: false });
  for (const m of readDir(customDir())) byId.set(m.id, { ...m, custom: true });
  const collator = new Intl.Collator(languageInfo(lang).locale);
  return [...byId.values()].sort((a, b) => collator.compare(marketName(a, lang), marketName(b, lang)));
}

export function getMarket(id: string | undefined): Market {
  return listMarkets().find((m) => m.id === id) ?? unknownMarket(id ?? 'remote');
}

/** English market names, for prompts. */
export const marketNamesForPrompt = (ids: string[]) => ids.map((id) => marketName(getMarket(id), 'en'));

/** Creates or replaces a custom market (also used to change a bundled one: the copy takes precedence). */
export async function saveCustomMarket(id: string, input: unknown): Promise<Market> {
  if (!MARKET_ID.test(id)) throw new UserError('errors.invalidMarket');
  const market = Market.parse({ ...(input as object), id });
  await writeData(path.join(customDir(), `${id}.json`), JSON.stringify(market, null, 2) + '\n');
  return market;
}

/** Removes a custom market. For a bundled one that was changed, this restores the bundled version. */
export async function deleteCustomMarket(id: string) {
  if (!MARKET_ID.test(id)) throw new UserError('errors.invalidMarket');
  if (!listMarkets().some((m) => m.id === id && m.custom)) throw new NotFoundError('errors.marketNotFound');
  await removeFile(path.join(customDir(), `${id}.json`));
}

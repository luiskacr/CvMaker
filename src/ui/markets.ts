'use client';
/** The market catalog (bundled plus the person's own), loaded once per page and shared by every component. */
import { useCallback, useEffect, useState } from 'react';
import type { MarketEntry } from '../core/markets.ts';
import { apiRoot } from './api.ts';

let cache: Promise<MarketEntry[]> | null = null;
const listeners = new Set<(list: MarketEntry[]) => void>();

function load(force = false) {
  if (force || !cache) cache = apiRoot<MarketEntry[]>('/markets').catch(() => []);
  void cache.then((list) => listeners.forEach((l) => l(list)));
  return cache;
}

/** `markets` is null while loading. `reload` refreshes every component after a market is added or edited. */
export function useMarkets() {
  const [markets, setMarkets] = useState<MarketEntry[] | null>(null);
  useEffect(() => {
    listeners.add(setMarkets);
    void load();
    return () => void listeners.delete(setMarkets);
  }, []);
  const reload = useCallback(() => load(true), []);
  const byId = useCallback((id: string) => markets?.find((m) => m.id === id), [markets]);
  return { markets, byId, reload };
}

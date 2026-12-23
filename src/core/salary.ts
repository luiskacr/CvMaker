import type { Salary } from './schema.ts';

type Ref = Salary['references'][number];
/**
 * Converts a salary reference to the person's period. Only when currency and gross/net match;
 * otherwise it is not comparable and the function returns null.
 */
export function comparable(
  r: Ref,
  to: Pick<Salary, 'currency' | 'period' | 'basis'>,
): { low: number; high: number } | null {
  if (r.currency !== to.currency || r.basis !== to.basis || (r.low === null && r.high === null)) return null;
  const f = r.period === to.period ? 1 : r.period === 'year' ? 1 / 12 : 12;
  const low = (r.low ?? r.high)! * f,
    high = (r.high ?? r.low)! * f;
  return { low: Math.min(low, high), high: Math.max(low, high) };
}

/** Numbers in a text that do not come from the person's data (or from a monthly/yearly conversion of it). */
export function unknownNumbers(text: string, sal: Salary): number[] {
  const known: number[] = [];
  [sal.minimum, sal.target, sal.opening, ...sal.references.flatMap((x) => [x.low, x.high])].forEach((n) => {
    if (n) known.push(n, n * 12, n / 12);
  });
  const found = (text.match(/\d[\d.,]*\d|\d/g) ?? [])
    .map((x) => Number(x.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n >= 100);
  return [...new Set(found.filter((n) => !known.some((k) => Math.abs(k - n) <= Math.max(1, k * 0.005))))];
}

/**
 * Public holidays and business days. Each market lists its holidays as rules (markets/*.json), so the
 * dates are computed for any year:
 *
 *   { "date": "12-25" }                         fixed day
 *   { "easter": -2 }                            days from Easter Sunday (Good Friday)
 *   { "month": 1, "weekday": 1, "nth": 3 }      3rd Monday of January (nth -1 = last)
 *   { "month": 5, "weekday": 1, "before": 25 }  last Monday before May 25
 *   "moveToMonday": true                        moved to the next Monday (Colombia's Ley Emiliani)
 *   "weekend": "next" | "nearest"               observed on the next weekday, or Fri/Mon, if on a weekend
 *   "ifSunday": -1                              moved by that many days if it falls on a Sunday
 *
 * Laws sometimes move a holiday in a given year; people can adjust their market from the app.
 */
import { z } from 'zod';
import type { Lang } from './i18n.ts';

const LocalizedText = z.union([z.string(), z.record(z.string(), z.string())]);

export const HolidayRule = z.object({
  name: LocalizedText,
  date: z
    .string()
    .regex(/^\d{2}-\d{2}$/)
    .optional(),
  easter: z.number().int().optional(),
  month: z.number().int().min(1).max(12).optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  nth: z.number().int().min(-1).max(5).optional(),
  before: z.number().int().min(1).max(31).optional(),
  moveToMonday: z.boolean().optional(),
  weekend: z.enum(['next', 'nearest']).optional(),
  ifSunday: z.number().int().optional(),
});
export type HolidayRule = z.infer<typeof HolidayRule>;
export type Holiday = { date: string; name: string };

const pad = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD of a local date. */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** Easter Sunday (Gregorian calendar, anonymous algorithm). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function baseDate(rule: HolidayRule, year: number): Date | null {
  if (rule.date) {
    const [m, d] = rule.date.split('-').map(Number);
    return new Date(year, m - 1, d);
  }
  if (rule.easter !== undefined) return addDays(easterSunday(year), rule.easter);
  if (rule.month && rule.weekday !== undefined) {
    if (rule.before) {
      let d = addDays(new Date(year, rule.month - 1, rule.before), -1);
      while (d.getDay() !== rule.weekday) d = addDays(d, -1);
      return d;
    }
    if (rule.nth === -1) {
      let d = new Date(year, rule.month, 0); // last day of the month
      while (d.getDay() !== rule.weekday) d = addDays(d, -1);
      return d;
    }
    if (rule.nth) {
      let d = new Date(year, rule.month - 1, 1);
      while (d.getDay() !== rule.weekday) d = addDays(d, 1);
      return addDays(d, 7 * (rule.nth - 1));
    }
  }
  return null;
}

/** The holidays of a set of rules in a year, sorted by date. */
export function holidaysInYear(rules: HolidayRule[], year: number, lang: Lang = 'en'): Holiday[] {
  const label = (t: HolidayRule['name']) =>
    typeof t === 'string' ? t : (t[lang] ?? t.en ?? Object.values(t)[0] ?? '');
  const taken = new Set<string>();
  const out: Holiday[] = [];
  // Fixed rules first, so weekend substitutes skip days that are already holidays.
  const ordered = [...rules].sort((a, b) => Number(!!a.weekend) - Number(!!b.weekend));
  for (const rule of ordered) {
    let d = baseDate(rule, year);
    if (!d) continue;
    if (rule.moveToMonday && d.getDay() !== 1) d = addDays(d, (8 - d.getDay()) % 7);
    if (rule.ifSunday && d.getDay() === 0) d = addDays(d, rule.ifSunday);
    if (rule.weekend === 'nearest' && isWeekend(d)) d = addDays(d, d.getDay() === 6 ? -1 : 1);
    if (rule.weekend === 'next') while (isWeekend(d) || taken.has(ymd(d))) d = addDays(d, 1);
    taken.add(ymd(d));
    out.push({ date: ymd(d), name: label(rule.name) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Holiday dates between two dates (inclusive), as a set of YYYY-MM-DD. */
export function holidaySet(rules: HolidayRule[], from: string, to: string): Set<string> {
  const set = new Set<string>();
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const h of holidaysInYear(rules, y))
      if (h.date >= from.slice(0, 10) && h.date <= to.slice(0, 10)) set.add(h.date);
  }
  return set;
}

/** A weekday that is not a holiday. */
export const isBusinessDay = (date: string, holidays: Set<string>) =>
  !isWeekend(parse(date)) && !holidays.has(date.slice(0, 10));

/** The date `days` business days after `from` (weekends and holidays do not count). */
export function addBusinessDays(from: string, days: number, rules: HolidayRule[]): string {
  const start = parse(from);
  const holidays = holidaySet(rules, ymd(start), ymd(addDays(start, days * 2 + 30)));
  let d = start;
  for (let left = days; left > 0;) {
    d = addDays(d, 1);
    if (isBusinessDay(ymd(d), holidays)) left--;
  }
  return ymd(d);
}

/** Business days from `from` until `to` (exclusive of `from`, inclusive of `to`). */
export function businessDaysBetween(from: string, to: string, rules: HolidayRule[]): number {
  const start = parse(from);
  const end = parse(to);
  if (end <= start) return 0;
  const holidays = holidaySet(rules, ymd(start), ymd(end));
  let count = 0;
  for (let d = addDays(start, 1); d <= end; d = addDays(d, 1)) if (isBusinessDay(ymd(d), holidays)) count++;
  return count;
}

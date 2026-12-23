/** Holidays computed from the rules in markets/*.json, checked against known dates. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  addBusinessDays,
  businessDaysBetween,
  easterSunday,
  holidaysInYear,
  ymd,
} from '../../src/core/holidays.ts';
import { Market } from '../../src/core/markets.ts';

const market = (id: string) =>
  Market.parse(
    JSON.parse(readFileSync(path.resolve(import.meta.dirname, `../../markets/${id}.json`), 'utf8')),
  );
const dates = (id: string, year: number) => holidaysInYear(market(id).holidays, year).map((h) => h.date);

describe('holiday rules', () => {
  it('computes Easter', () => {
    assert.equal(ymd(easterSunday(2026)), '2026-04-05');
    assert.equal(ymd(easterSunday(2027)), '2027-03-28');
    assert.equal(ymd(easterSunday(2025)), '2025-04-20');
  });

  it('Costa Rica: fixed days and Holy Week', () => {
    const cr = dates('cr', 2026);
    for (const d of ['2026-01-01', '2026-04-02', '2026-04-03', '2026-04-11', '2026-09-15', '2026-12-25']) {
      assert.ok(cr.includes(d), d);
    }
    assert.equal(
      holidaysInYear(market('cr').holidays, 2026, 'es').find((h) => h.date === '2026-12-25')?.name,
      'Navidad',
    );
  });

  it('United States: nth weekdays and observed days', () => {
    const us = dates('us', 2026);
    assert.ok(us.includes('2026-01-19'), 'MLK Day');
    assert.ok(us.includes('2026-05-25'), 'Memorial Day');
    assert.ok(us.includes('2026-11-26'), 'Thanksgiving');
    assert.ok(us.includes('2026-07-03'), 'July 4 on Saturday is observed on Friday');
  });

  it('Colombia: holidays moved to Monday and Easter-based Mondays', () => {
    const co = dates('co', 2026);
    assert.ok(co.includes('2026-01-12'), 'Epiphany moved to Monday');
    assert.ok(co.includes('2026-05-18'), 'Ascension Monday');
    assert.ok(co.includes('2026-06-08'), 'Corpus Christi Monday');
  });

  it('Canada and the United Kingdom: rules before a date and weekend substitutes', () => {
    assert.ok(dates('ca', 2026).includes('2026-05-18'), 'Victoria Day');
    const uk = dates('uk', 2027);
    assert.ok(uk.includes('2027-12-27') && uk.includes('2027-12-28'), 'Christmas and Boxing Day substitutes');
    assert.ok(
      dates('nl', 2025).includes('2025-04-26'),
      "King's Day moves to Saturday when it falls on Sunday",
    );
  });
});

describe('business days', () => {
  const cr = market('cr').holidays;
  it('skip weekends and holidays', () => {
    // Wed Dec 23 2026 + 3 business days: Thu 24, (Fri 25 holiday), (weekend), Mon 28, Tue 29.
    assert.equal(addBusinessDays('2026-12-23', 3, cr), '2026-12-29');
    assert.equal(businessDaysBetween('2026-12-23', '2026-12-29', cr), 3);
  });
  it('without holidays, only weekends are skipped', () => {
    assert.equal(addBusinessDays('2026-12-23', 3, []), '2026-12-28');
  });
});

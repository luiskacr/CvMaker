'use client';
import { Banknote, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { comparable } from '../../core/salary.ts';
import type { Salary, SalaryResult } from '../../core/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import { Callout, Card, CopyButton, Empty, Field, IconButton, useAutosave } from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { currencyOptions, today } from '../format.ts';
import { useMarkets } from '../markets.ts';

type Advice = SalaryResult & { warnings: string[] };
const uid = () => Math.random().toString(36).slice(2, 10);
export const money = (n: number | null, c: string, lang: string) =>
  n === null
    ? '—'
    : new Intl.NumberFormat(lang, {
        style: 'currency',
        currency: c,
        currencyDisplay: 'narrowSymbol',
        maximumFractionDigits: 0,
      }).format(n);
const numIn = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v.replace(/[^\d.]/g, '')) || 0));

export function SalaryPage() {
  return (
    <div className="page">
      <SalaryTab />
    </div>
  );
}

export function SalaryTab() {
  const { id, d, patch, t, lang } = usePerson();
  const [s, setS] = useState<Salary>(d.salary),
    [extra, setExtra] = useState('');
  const save = useAutosave(s, async (v) => {
    await api(`/${id}/salary`, 'PUT', v);
    patch({ salary: v });
  });
  const role =
    d.goals.targets[0]?.split(',')[0]?.trim() ||
    d.career?.current.title ||
    d.profile.headline.split('|')[0]?.trim() ||
    '';
  const { byId } = useMarkets();
  const personMarkets = d.config.markets.map(byId).filter((m) => !!m);
  const place = personMarkets[0]?.place ?? '';
  const searches: [string, string][] = [
    ['Glassdoor', 'site:glassdoor.com'],
    ['Levels.fyi', 'site:levels.fyi'],
    ['LinkedIn', 'site:linkedin.com/salary'],
    [t('salaryPage.salarySurveys'), t('salaryPage.salarySurvey', { year: new Date().getFullYear() })],
  ];
  const ref = (i: number, v: Partial<Salary['references'][number]>) =>
    setS({ ...s, references: s.references.map((r, j) => (j === i ? { ...r, ...v } : r)) });
  const sel = (label: string, value: string, on: (v: string) => void, o: [string, string][]) => (
    <Field label={label}>
      <select className="input" value={value} onChange={(e) => on(e.target.value)}>
        {o.map(([a, b]) => (
          <option key={a} value={a}>
            {b}
          </option>
        ))}
      </select>
    </Field>
  );
  const cur = currencyOptions(lang, [s.currency, ...personMarkets.map((m) => m.currency)]),
    per: [string, string][] = [
      ['month', t('common.monthly')],
      ['year', t('common.yearly')],
    ],
    bas: [string, string][] = [
      ['gross', t('salaryPage.gross')],
      ['net', t('salaryPage.net')],
    ];
  const a = d.salaryAdvice as Advice | null;
  const ev = new Map<string, string>();
  d.profile.experience.forEach((x) => {
    ev.set(x.id, `${x.title}, ${x.company}`);
    x.bullets.forEach((b) => ev.set(b.id, b.text));
  });
  [...d.profile.skills, ...d.profile.certifications, ...d.profile.languages].forEach((x) =>
    ev.set(x.id, `${x.label}: ${x.text}`),
  );
  return (
    <>
      <Card title={t('salaryPage.yourExpectation')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          {sel(
            t('common.currency'),
            s.currency,
            (v) => setS({ ...s, currency: v as Salary['currency'] }),
            cur,
          )}
          {sel(t('common.period'), s.period, (v) => setS({ ...s, period: v as Salary['period'] }), per)}
          {sel(t('common.type'), s.basis, (v) => setS({ ...s, basis: v as Salary['basis'] }), bas)}
        </div>
        <div className="grid">
          {(
            [
              ['minimum', t('salaryPage.minimumAcceptable'), t('salaryPage.youWouldNotAcceptLess')],
              ['target', t('salaryPage.target'), t('salaryPage.whatYouExpectToGet')],
              ['opening', t('salaryPage.openingNumber'), t('salaryPage.whatYouWouldSayFirstAbove')],
            ] as const
          ).map(([k, l, h]) => (
            <Field key={k} label={l} hint={`${h} ${s[k] !== null ? money(s[k], s.currency, lang) : ''}`}>
              <input
                className="input"
                inputMode="numeric"
                value={s[k] ?? ''}
                onChange={(e) => setS({ ...s, [k]: numIn(e.target.value) })}
              />
            </Field>
          ))}
        </div>
        {s.minimum !== null && s.target !== null && s.target < s.minimum && (
          <Callout tone="warning" title={t('salaryPage.targetIsBelowTheMinimum')} />
        )}
        <Field label={t('common.notes')} hint={t('salaryPage.benefitsYouCareAboutWorkMode')}>
          <textarea
            className="input"
            rows={2}
            value={s.notes}
            onChange={(e) => setS({ ...s, notes: e.target.value })}
          />
        </Field>
      </Card>

      <Card
        title={t('salaryPage.references')}
        action={
          <button
            className="btn ghost sm"
            onClick={() =>
              setS({
                ...s,
                references: [
                  ...s.references,
                  {
                    id: uid(),
                    source: '',
                    url: '',
                    date: today(),
                    role,
                    place,
                    kind: 'base',
                    low: null,
                    high: null,
                    currency: s.currency,
                    period: s.period,
                    basis: s.basis,
                    note: '',
                  },
                ],
              })
            }
          >
            <Plus aria-hidden />
            {t('salaryPage.addReference')}
          </button>
        }
      >
        <div className="stack-sm">
          <p className="muted small">
            {t('salaryPage.searchRangesFor')} <b>{role || t('salaryPage.yourRole')}</b>{' '}
            {t('salaryPage.andWriteDownWhatYouFind')}
          </p>
          <div className="row">
            {searches.map(([n, q]) => (
              <a
                key={n}
                className="btn secondary sm"
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/search?q=${encodeURIComponent(`${t('salaryPage.salary')} ${role} ${place} ${q}`)}`}
              >
                <Search aria-hidden />
                {n}
              </a>
            ))}
          </div>
        </div>
        {!s.references.length ? (
          <Empty icon={Banknote} title={t('salaryPage.noReferencesYet')}>
            {t('salaryPage.addAtLeastTwoOrThree')}
          </Empty>
        ) : (
          <div className="stack-sm">
            {s.references.map((r, i) => (
              <div key={r.id} className="card stack-sm" style={{ padding: 14 }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
                  <Field label={t('salaryPage.source')}>
                    <input
                      className="input"
                      value={r.source}
                      onChange={(e) => ref(i, { source: e.target.value })}
                      placeholder="Glassdoor"
                    />
                  </Field>
                  <Field label={t('common.role')}>
                    <input
                      className="input"
                      value={r.role}
                      onChange={(e) => ref(i, { role: e.target.value })}
                    />
                  </Field>
                  <Field label={t('salaryPage.place')}>
                    <input
                      className="input"
                      value={r.place}
                      onChange={(e) => ref(i, { place: e.target.value })}
                    />
                  </Field>
                  <Field label={t('salaryPage.dataDate')}>
                    <input
                      className="input"
                      type="date"
                      value={r.date}
                      onChange={(e) => ref(i, { date: e.target.value })}
                    />
                  </Field>
                  <Field label={t('salaryPage.from')}>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={r.low ?? ''}
                      onChange={(e) => ref(i, { low: numIn(e.target.value) })}
                    />
                  </Field>
                  <Field label={t('salaryPage.to')}>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={r.high ?? ''}
                      onChange={(e) => ref(i, { high: numIn(e.target.value) })}
                    />
                  </Field>
                  {sel(
                    t('common.currency'),
                    r.currency,
                    (v) => ref(i, { currency: v as Salary['currency'] }),
                    cur,
                  )}
                  {sel(t('common.period'), r.period, (v) => ref(i, { period: v as Salary['period'] }), per)}
                  {sel(t('common.type'), r.basis, (v) => ref(i, { basis: v as Salary['basis'] }), bas)}
                  {sel(t('salaryPage.includes'), r.kind, (v) => ref(i, { kind: v as 'base' | 'total' }), [
                    ['base', t('salaryPage.baseSalary')],
                    ['total', t('salaryPage.totalCompensation')],
                  ])}
                </div>
                <div className="row" style={{ alignItems: 'end', flexWrap: 'nowrap' }}>
                  <div className="grow">
                    <Field label={t('common.link')}>
                      <input
                        className="input"
                        value={r.url}
                        onChange={(e) => ref(i, { url: e.target.value })}
                        placeholder="https://"
                      />
                    </Field>
                  </div>
                  {/^https?:\/\//.test(r.url) && (
                    <a
                      className="btn secondary icon"
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={t('salaryPage.openSource')}
                    >
                      <ExternalLink aria-hidden />
                    </a>
                  )}
                  <IconButton
                    icon={Trash2}
                    variant="danger"
                    label={t('salaryPage.removeReference')}
                    onClick={() => setS({ ...s, references: s.references.filter((_, j) => j !== i) })}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <RangeChart s={s} t={t} lang={lang} />

      <Card title={t('salaryPage.doesYourProfileFitAndWhat')}>
        <Field label={t('common.contextOptional')} hint={t('salaryPage.forExampleAnOfferYouGot')}>
          <textarea className="input" rows={2} value={extra} onChange={(e) => setExtra(e.target.value)} />
        </Field>
        <AiTask<Advice>
          path={`/${id}`}
          task="salary"
          t={t}
          refine={!!a}
          icon={Banknote}
          variant={a ? 'secondary' : 'primary'}
          label={a ? t('common.analyzeAgain') : t('salaryPage.analyzeMySalary')}
          before={() => api(`/${id}/salary`, 'PUT', s)}
          body={() => ({ extra })}
          onResult={(r) => patch({ salaryAdvice: r })}
        />
        {a && (
          <div className="stack">
            {a.profileFit && (
              <Callout tone="info" title={t('salaryPage.doesYourProfileSupportThatSalary')}>
                {a.profileFit}
              </Callout>
            )}
            {!!a.toReach?.length && (
              <div className="stack-sm">
                <h3>{t('salaryPage.toReachIt')}</h3>
                <div className="list">
                  {a.toReach.map((x) => (
                    <div key={x.gap}>
                      <b>{x.gap}</b>
                      <div className="small">{x.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!!a.selling?.length && (
              <div className="stack-sm">
                <h3>{t('salaryPage.howToSellYourselfBetter')}</h3>
                <div className="list">
                  {a.selling.map((x) => (
                    <div key={x.point}>
                      <span>{x.point}</span>
                      {x.evidence
                        .filter((e) => ev.has(e))
                        .map((e) => (
                          <div key={e} className="small muted">
                            ↳ {ev.get(e)}
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {a.warnings.map((w) => (
              <Callout key={w} tone="warning" title={w}>
                {t('salaryPage.checkThoseNumbersBeforeUsingThem')}
              </Callout>
            ))}
            <p>{a.summary}</p>
            {a.position && <p className="muted">{a.position}</p>}
            <div className="stack-sm">
              {a.script.map((x, i) => (
                <div key={i} className="card stack-sm" style={{ padding: 14 }}>
                  <div className="row between">
                    <b>
                      {
                        {
                          early: t('salaryPage.ifAskedEarly'),
                          number: t('salaryPage.ifTheyInsistOnANumber'),
                          offer: t('salaryPage.whenYouGetTheOffer'),
                          counter: t('salaryPage.toNegotiate'),
                        }[x.moment]
                      }
                    </b>
                    <CopyButton text={x.say} label={t('common.copy')} done={t('common.copied')} />
                  </div>
                  <p>{x.say}</p>
                </div>
              ))}
            </div>
            {!!a.compare.length && (
              <div>
                <h3>{t('salaryPage.besidesSalaryCheck')}</h3>
                <ul style={{ paddingLeft: 18 }}>
                  {a.compare.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            {!!a.missing.length && (
              <Callout title={t('salaryPage.missingData')}>
                <ul style={{ paddingLeft: 18 }}>
                  {a.missing.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Callout>
            )}
            {!!a.cautions.length && (
              <Callout tone="warning" title={t('salaryPage.caution')}>
                <ul style={{ paddingLeft: 18 }}>
                  {a.cautions.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Callout>
            )}
          </div>
        )}
      </Card>
    </>
  );
}

/** Reference ranges on a shared axis, with the person's numbers as lines. */
function RangeChart({ s, t, lang }: { s: Salary; t: T; lang: string }) {
  const rows = s.references.map((r) => ({ r, v: comparable(r, s) })),
    ok = rows.filter((x) => x.v) as { r: Salary['references'][number]; v: { low: number; high: number } }[];
  const marks = (
    [
      ['minimum', t('salaryPage.minimum')],
      ['target', t('salaryPage.target')],
      ['opening', t('salaryPage.opening')],
    ] as const
  )
    .filter(([k]) => s[k] !== null)
    .map(([k, l]) => ({ k, l, v: s[k]! }));
  if (!ok.length) return null;
  const vals = [...ok.flatMap((x) => [x.v.low, x.v.high]), ...marks.map((m) => m.v)],
    lo = Math.min(...vals),
    hi = Math.max(...vals),
    pad = (hi - lo) * 0.08 || hi * 0.1;
  const min = Math.max(0, lo - pad),
    max = hi + pad,
    pos = (n: number) => `${((n - min) / (max - min)) * 100}%`;
  const fm = (n: number) => money(n, s.currency, lang),
    per = s.period === 'month' ? t('salaryPage.monthly') : t('salaryPage.yearly');
  const skipped = rows.length - ok.length;
  return (
    <Card
      title={t('salaryPage.comparison')}
      action={
        <span className="muted small">
          {s.currency} · {per} · {s.basis === 'gross' ? t('salaryPage.gross2') : t('salaryPage.net2')}
        </span>
      }
    >
      <figure
        className="ranges"
        role="img"
        aria-label={`${t('salaryPage.referenceRanges')}: ${ok.map((x) => `${x.r.source || '—'} ${fm(x.v.low)}–${fm(x.v.high)}`).join('; ')}. ${marks.map((m) => `${m.l} ${fm(m.v)}`).join('; ')}`}
      >
        <div className="rg-marks" aria-hidden>
          {marks.map((m) => (
            <span key={m.k} className={`rg-mark ${m.k}`} style={{ left: pos(m.v) }}>
              <b>{m.l}</b>
              <span>{fm(m.v)}</span>
            </span>
          ))}
        </div>
        {ok.map(({ r, v }) => (
          <div key={r.id} className="rg-row">
            <span className="rg-label">
              {r.source || '—'}
              <span className="muted small">
                {' '}
                {r.kind === 'total' ? t('salaryPage.total') : ''} {r.date?.slice(0, 7)}
              </span>
            </span>
            <div className="rg-track">
              {marks.map((m) => (
                <i key={m.k} className={`rg-line ${m.k}`} style={{ left: pos(m.v) }} />
              ))}
              <span
                className="rg-bar"
                title={`${r.source}: ${fm(v.low)} – ${fm(v.high)}`}
                style={{ left: pos(v.low), width: `max(8px, calc(${pos(v.high)} - ${pos(v.low)}))` }}
              />
            </div>
            <span className="rg-val small">
              {fm(v.low)} – {fm(v.high)}
            </span>
          </div>
        ))}
      </figure>
      {skipped > 0 && (
        <p className="muted small">{t('salaryPage.referenceSHiddenBecauseTheyUse', { skipped })}</p>
      )}
      {ok.some((x) => x.r.kind === 'total') && (
        <p className="muted small">{t('salaryPage.someReferencesAreTotalCompensationBonuses')}</p>
      )}
    </Card>
  );
}

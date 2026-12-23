'use client';
import { Banknote, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { marketOf } from '../../lib/markets.ts';
import { comparable } from '../../lib/salary.ts';
import type { Salary, SalaryResult } from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import { Callout, Card, CopyButton, Empty, Field, IconButton, useAutosave } from '../kit.tsx';
import { SaveState, today, usePerson } from '../shell.tsx';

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
  const place = marketOf(d.config.market).place;
  const searches: [string, string][] = [
    ['Glassdoor', 'site:glassdoor.com'],
    ['Levels.fyi', 'site:levels.fyi'],
    ['LinkedIn', 'site:linkedin.com/salary'],
    [t('Encuestas salariales', 'Salary surveys'), t('encuesta salarial 2026', 'salary survey 2026')],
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
  const cur: [string, string][] = [
      ['CRC', '₡ CRC'],
      ['USD', '$ USD'],
      ['EUR', '€ EUR'],
    ],
    per: [string, string][] = [
      ['month', t('Mensual', 'Monthly')],
      ['year', t('Anual', 'Yearly')],
    ],
    bas: [string, string][] = [
      ['gross', t('Bruto', 'Gross')],
      ['net', t('Neto', 'Net')],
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
      <Card title={t('Su expectativa', 'Your expectation')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          {sel(
            t('Moneda', 'Currency'),
            s.currency,
            (v) => setS({ ...s, currency: v as Salary['currency'] }),
            cur,
          )}
          {sel(t('Período', 'Period'), s.period, (v) => setS({ ...s, period: v as Salary['period'] }), per)}
          {sel(t('Tipo', 'Type'), s.basis, (v) => setS({ ...s, basis: v as Salary['basis'] }), bas)}
        </div>
        <div className="grid">
          {(
            [
              [
                'minimum',
                t('Mínimo aceptable', 'Minimum acceptable'),
                t('Por debajo no aceptaría.', 'You would not accept less.'),
              ],
              ['target', t('Objetivo', 'Target'), t('Lo que espera obtener.', 'What you expect to get.')],
              [
                'opening',
                t('Cifra inicial', 'Opening number'),
                t(
                  'Lo que diría primero, por encima del objetivo.',
                  'What you would say first, above target.',
                ),
              ],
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
          <Callout
            tone="warning"
            title={t('El objetivo es menor que el mínimo.', 'Target is below the minimum.')}
          />
        )}
        <Field
          label={t('Notas', 'Notes')}
          hint={t(
            'Beneficios que le importan, modalidad, si es contratista o empleado.',
            'Benefits you care about, work mode, contractor or employee.',
          )}
        >
          <textarea
            className="input"
            rows={2}
            value={s.notes}
            onChange={(e) => setS({ ...s, notes: e.target.value })}
          />
        </Field>
      </Card>

      <Card
        title={t('Referencias', 'References')}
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
            {t('Agregar referencia', 'Add reference')}
          </button>
        }
      >
        <div className="stack-sm">
          <p className="muted small">
            {t('Busque rangos para', 'Search ranges for')} <b>{role || t('su puesto', 'your role')}</b>{' '}
            {t(
              'y anote lo que encuentre con su fuente. La app no copia datos de esos sitios.',
              'and write down what you find with its source. The app does not copy data from those sites.',
            )}
          </p>
          <div className="row">
            {searches.map(([n, q]) => (
              <a
                key={n}
                className="btn secondary sm"
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/search?q=${encodeURIComponent(`${t('salario', 'salary')} ${role} ${place} ${q}`)}`}
              >
                <Search aria-hidden />
                {n}
              </a>
            ))}
          </div>
        </div>
        {!s.references.length ? (
          <Empty icon={Banknote} title={t('Sin referencias todavía', 'No references yet')}>
            {t(
              'Agregue al menos dos o tres de fuentes distintas. Una sola cifra no alcanza para decidir.',
              'Add at least two or three from different sources. One number is not enough to decide.',
            )}
          </Empty>
        ) : (
          <div className="stack-sm">
            {s.references.map((r, i) => (
              <div key={r.id} className="card stack-sm" style={{ padding: 14 }}>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
                  <Field label={t('Fuente', 'Source')}>
                    <input
                      className="input"
                      value={r.source}
                      onChange={(e) => ref(i, { source: e.target.value })}
                      placeholder="Glassdoor"
                    />
                  </Field>
                  <Field label={t('Puesto', 'Role')}>
                    <input
                      className="input"
                      value={r.role}
                      onChange={(e) => ref(i, { role: e.target.value })}
                    />
                  </Field>
                  <Field label={t('Lugar', 'Place')}>
                    <input
                      className="input"
                      value={r.place}
                      onChange={(e) => ref(i, { place: e.target.value })}
                    />
                  </Field>
                  <Field label={t('Fecha del dato', 'Data date')}>
                    <input
                      className="input"
                      type="date"
                      value={r.date}
                      onChange={(e) => ref(i, { date: e.target.value })}
                    />
                  </Field>
                  <Field label={t('Desde', 'From')}>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={r.low ?? ''}
                      onChange={(e) => ref(i, { low: numIn(e.target.value) })}
                    />
                  </Field>
                  <Field label={t('Hasta', 'To')}>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={r.high ?? ''}
                      onChange={(e) => ref(i, { high: numIn(e.target.value) })}
                    />
                  </Field>
                  {sel(
                    t('Moneda', 'Currency'),
                    r.currency,
                    (v) => ref(i, { currency: v as Salary['currency'] }),
                    cur,
                  )}
                  {sel(
                    t('Período', 'Period'),
                    r.period,
                    (v) => ref(i, { period: v as Salary['period'] }),
                    per,
                  )}
                  {sel(t('Tipo', 'Type'), r.basis, (v) => ref(i, { basis: v as Salary['basis'] }), bas)}
                  {sel(t('Incluye', 'Includes'), r.kind, (v) => ref(i, { kind: v as 'base' | 'total' }), [
                    ['base', t('Salario base', 'Base salary')],
                    ['total', t('Compensación total', 'Total compensation')],
                  ])}
                </div>
                <div className="row" style={{ alignItems: 'end', flexWrap: 'nowrap' }}>
                  <div className="grow">
                    <Field label={t('Enlace', 'Link')}>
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
                      aria-label={t('Abrir fuente', 'Open source')}
                    >
                      <ExternalLink aria-hidden />
                    </a>
                  )}
                  <IconButton
                    icon={Trash2}
                    variant="danger"
                    label={t('Quitar referencia', 'Remove reference')}
                    onClick={() => setS({ ...s, references: s.references.filter((_, j) => j !== i) })}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <RangeChart s={s} t={t} lang={lang} />

      <Card title={t('¿Le alcanza el perfil y qué decir?', 'Does your profile fit and what to say?')}>
        <Field
          label={t('Contexto (opcional)', 'Context (optional)')}
          hint={t(
            'Por ejemplo: una oferta recibida, la vacante o lo que le preguntaron.',
            'For example: an offer you got, the job, or what you were asked.',
          )}
        >
          <textarea className="input" rows={2} value={extra} onChange={(e) => setExtra(e.target.value)} />
        </Field>
        <AiTask<Advice>
          path={`/${id}`}
          task="salary"
          t={t}
          refine={!!a}
          icon={Banknote}
          variant={a ? 'secondary' : 'primary'}
          label={a ? t('Analizar de nuevo', 'Analyze again') : t('Analizar mi salario', 'Analyze my salary')}
          before={() => api(`/${id}/salary`, 'PUT', s)}
          body={() => ({ extra })}
          onResult={(r) => patch({ salaryAdvice: r })}
        />
        {a && (
          <div className="stack">
            {a.profileFit && (
              <Callout
                tone="info"
                title={t('¿Su perfil respalda ese salario?', 'Does your profile support that salary?')}
              >
                {a.profileFit}
              </Callout>
            )}
            {!!a.toReach?.length && (
              <div className="stack-sm">
                <h3>{t('Para alcanzarlo', 'To reach it')}</h3>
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
                <h3>{t('Cómo venderse mejor', 'How to sell yourself better')}</h3>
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
                {t('Verifique esas cifras antes de usarlas.', 'Check those numbers before using them.')}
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
                          early: t('Si le preguntan pronto', 'If asked early'),
                          number: t('Si insisten en una cifra', 'If they insist on a number'),
                          offer: t('Al recibir la oferta', 'When you get the offer'),
                          counter: t('Para negociar', 'To negotiate'),
                        }[x.moment]
                      }
                    </b>
                    <CopyButton text={x.say} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />
                  </div>
                  <p>{x.say}</p>
                </div>
              ))}
            </div>
            {!!a.compare.length && (
              <div>
                <h3>{t('Además del salario, revise', 'Besides salary, check')}</h3>
                <ul style={{ paddingLeft: 18 }}>
                  {a.compare.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            {!!a.missing.length && (
              <Callout title={t('Faltan datos', 'Missing data')}>
                <ul style={{ paddingLeft: 18 }}>
                  {a.missing.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Callout>
            )}
            {!!a.cautions.length && (
              <Callout tone="warning" title={t('Cuidado', 'Caution')}>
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

/** Rangos de referencia en un eje común, con las cifras de la persona como líneas. */
function RangeChart({ s, t, lang }: { s: Salary; t: T; lang: string }) {
  const rows = s.references.map((r) => ({ r, v: comparable(r, s) })),
    ok = rows.filter((x) => x.v) as { r: Salary['references'][number]; v: { low: number; high: number } }[];
  const marks = (
    [
      ['minimum', t('Mínimo', 'Minimum')],
      ['target', t('Objetivo', 'Target')],
      ['opening', t('Inicial', 'Opening')],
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
    per = s.period === 'month' ? t('mensual', 'monthly') : t('anual', 'yearly');
  const skipped = rows.length - ok.length;
  return (
    <Card
      title={t('Comparación', 'Comparison')}
      action={
        <span className="muted small">
          {s.currency} · {per} · {s.basis === 'gross' ? t('bruto', 'gross') : t('neto', 'net')}
        </span>
      }
    >
      <figure
        className="ranges"
        role="img"
        aria-label={`${t('Rangos de referencia', 'Reference ranges')}: ${ok.map((x) => `${x.r.source || '—'} ${fm(x.v.low)}–${fm(x.v.high)}`).join('; ')}. ${marks.map((m) => `${m.l} ${fm(m.v)}`).join('; ')}`}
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
                {r.kind === 'total' ? t('total', 'total') : ''} {r.date?.slice(0, 7)}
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
        <p className="muted small">
          {t(
            `${skipped} referencia(s) no se muestran porque usan otra moneda o bruto/neto distinto. No se convierten monedas.`,
            `${skipped} reference(s) hidden because they use another currency or gross/net basis. Currencies are not converted.`,
          )}
        </p>
      )}
      {ok.some((x) => x.r.kind === 'total') && (
        <p className="muted small">
          {t(
            'Hay referencias de compensación total (incluye bonos o acciones); no se comparan igual que el salario base.',
            'Some references are total compensation (bonuses or stock); they do not compare equally to base salary.',
          )}
        </p>
      )}
    </Card>
  );
}

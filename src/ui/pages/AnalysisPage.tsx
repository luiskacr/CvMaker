'use client';
import { BarChart3, Check, Inbox, Mail, Scale, Search, Sparkles, Table } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  Interview,
  OfferDetails,
  type MailResult,
  type OffersResult,
  type PatternsResult,
} from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  Empty,
  Field,
  PageHeader,
  Skeleton,
  Tabs,
  useAutosave,
  useToast,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { reasonLabel } from './Track.tsx';

type Tab = 'metrics' | 'patterns' | 'mail' | 'offers';
export function AnalysisPage() {
  const { t } = usePerson(),
    params = useSearchParams(),
    router = useRouter(),
    path = usePathname();
  const q = params.get('tab'),
    tab: Tab = q === 'patterns' || q === 'mail' || q === 'offers' ? q : 'metrics';
  return (
    <div className="page">
      <PageHeader
        title={t('Análisis', 'Analysis')}
        description={t(
          'Cómo va su búsqueda, qué se repite, sus correos y sus ofertas.',
          'How your search is going, what repeats, your emails and your offers.',
        )}
      />
      <Tabs
        label={t('Secciones de análisis', 'Analysis sections')}
        value={tab}
        onChange={(k) => router.replace(k === 'metrics' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['metrics', t('Métricas', 'Metrics'), BarChart3],
          ['patterns', t('Patrones', 'Patterns'), Sparkles],
          ['mail', t('Correos', 'Emails'), Mail],
          ['offers', t('Ofertas', 'Offers'), Scale],
        ]}
      />
      {tab === 'metrics' ? (
        <Metrics />
      ) : tab === 'patterns' ? (
        <Patterns />
      ) : tab === 'mail' ? (
        <MailTab />
      ) : (
        <Offers />
      )}
    </div>
  );
}

type M = {
  funnel: { key: string; value: number }[];
  channels: { channel: string; applied: number; responded: number }[];
  reasons: { reason: string; count: number }[];
  weeks: { week: string; count: number }[];
  responseDays: number | null;
  closed: number;
};
/** Barras horizontales de un solo color, con el valor al final (reglas de gráficos del diseño). */
function Bars({
  rows,
  label,
  max,
  t,
  unit = '',
}: {
  rows: { label: string; value: number; note?: string }[];
  label: string;
  max?: number;
  t: T;
  unit?: string;
}) {
  const [table, setTable] = useState(false),
    top = Math.max(1, max ?? Math.max(...rows.map((r) => r.value)));
  return (
    <figure className="stack-sm" style={{ margin: 0 }}>
      <div className="row between">
        <figcaption className="small" style={{ fontWeight: 500 }}>
          {label}
        </figcaption>
        <Button size="sm" variant="ghost" icon={Table} aria-pressed={table} onClick={() => setTable(!table)}>
          {t('Tabla', 'Table')}
        </Button>
      </div>
      {table ? (
        <table className="t">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td style={{ textAlign: 'right' }}>
                  {r.value}
                  {unit}
                </td>
                <td className="muted small">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div
          className="bars"
          role="img"
          aria-label={`${label}: ${rows.map((r) => `${r.label} ${r.value}${unit}`).join(', ')}`}
        >
          {rows.map((r) => (
            <div
              key={r.label}
              className="bar-row"
              title={`${r.label}: ${r.value}${unit}${r.note ? ` · ${r.note}` : ''}`}
            >
              <span className="bar-l small">{r.label}</span>
              <span className="bar-track">
                <span className="bar-fill" style={{ width: `${(r.value / top) * 100}%` }} />
              </span>
              <span className="bar-v small">
                {r.value}
                {unit}
                {r.note && <span className="muted"> · {r.note}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
function Metrics() {
  const { id, t, lang } = usePerson();
  const [m, setM] = useState<M | null>(null);
  useEffect(() => {
    api<M>(`/${id}/metrics`).then(setM, () => {});
  }, [id]);
  if (!m) return <Skeleton h={300} />;
  const fl = {
    saved: t('Guardadas', 'Saved'),
    applied: t('Enviadas', 'Applied'),
    responded: t('Con respuesta', 'Got a response'),
    interview: t('Con entrevista', 'Interviewed'),
    offer: t('Con oferta', 'Offer'),
  } as Record<string, string>;
  const applied = m.funnel.find((x) => x.key === 'applied')?.value ?? 0;
  if (!applied)
    return (
      <Empty icon={BarChart3} title={t('Todavía no hay postulaciones enviadas', 'No applications sent yet')}>
        {t(
          'Registre sus postulaciones en Vacantes → Seguimiento y aquí verá cómo avanza.',
          'Log your applications in Jobs → Tracking to see your progress here.',
        )}
      </Empty>
    );
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—');
  return (
    <>
      {applied < 10 && (
        <Callout
          tone="info"
          title={t(
            `Con ${applied} postulaciones enviadas, los porcentajes describen, no prueban.`,
            `With ${applied} applications sent, percentages describe, they do not prove.`,
          )}
        />
      )}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        {(
          [
            [applied, t('Enviadas', 'Applied')],
            [pct(m.funnel[2].value, applied), t('Con respuesta', 'Response rate')],
            [pct(m.funnel[3].value, applied), t('Llegan a entrevista', 'Reach interview')],
            [
              m.responseDays === null
                ? '—'
                : `${m.responseDays.toLocaleString(lang, { maximumFractionDigits: 1 })} ${t('días', 'days')}`,
              t('Primera respuesta (mediana)', 'First response (median)'),
            ],
          ] as const
        ).map(([v, l]) => (
          <div key={l} className="card stat">
            <span className="v">{v}</span>
            <span className="l">{l}</span>
          </div>
        ))}
      </div>
      <Card>
        <Bars
          t={t}
          label={t('Dónde se quedan sus procesos', 'Where your processes stop')}
          rows={m.funnel.map((f) => ({
            label: fl[f.key],
            value: f.value,
            note: f.key !== 'saved' && applied ? pct(f.value, applied) : '',
          }))}
        />
      </Card>
      <div className="grid">
        <Card>
          <Bars
            t={t}
            label={t('Respuesta por canal', 'Response by channel')}
            rows={m.channels.map((c) => ({
              label: c.channel,
              value: c.responded,
              note: `${t('de', 'of')} ${c.applied} · ${pct(c.responded, c.applied)}`,
            }))}
            max={Math.max(...m.channels.map((c) => c.applied))}
          />
        </Card>
        <Card>
          {m.reasons.length ? (
            <Bars
              t={t}
              label={t('Cómo se cerraron', 'How they closed')}
              rows={m.reasons.map((r) => ({ label: reasonLabel(r.reason, t), value: r.count }))}
            />
          ) : (
            <p className="muted">{t('Ningún proceso cerrado todavía.', 'No closed processes yet.')}</p>
          )}
        </Card>
      </div>
      <Card>
        <Bars
          t={t}
          label={t('Postulaciones por semana (últimas 12)', 'Applications per week (last 12)')}
          rows={m.weeks.map((w) => ({
            label: new Date(`${w.week}T00:00:00`).toLocaleDateString(lang, {
              day: 'numeric',
              month: 'short',
            }),
            value: w.count,
          }))}
        />
      </Card>
    </>
  );
}

function Patterns() {
  const { id, d, patch, t } = usePerson(),
    r = d.patterns;
  const conf = {
    low: [t('Confianza baja', 'Low confidence'), ''],
    medium: [t('Confianza media', 'Medium confidence'), 'warning'],
    high: [t('Confianza alta', 'High confidence'), 'success'],
  } as const;
  return (
    <>
      <Card title={t('¿Qué se repite en su búsqueda?', 'What repeats in your search?')}>
        <p className="muted">
          {t(
            'La IA revisa sus procesos (etapas, canales, tiempos, requisitos que no aparecen, lo que salió en entrevistas) y separa lo que se repite de lo que no se puede concluir.',
            'AI reviews your processes (stages, channels, timing, missing requirements, interview notes) and separates what repeats from what cannot be concluded.',
          )}
        </p>
        <AiTask<PatternsResult>
          path={`/${id}`}
          task="patterns"
          t={t}
          icon={Sparkles}
          variant={r ? 'secondary' : 'primary'}
          refine={!!r}
          label={r ? t('Buscar de nuevo', 'Search again') : t('Buscar patrones', 'Find patterns')}
          onResult={(patterns) => patch({ patterns })}
        />
      </Card>
      {!r ? (
        <Empty icon={Search} title={t('Todavía no hay análisis', 'No analysis yet')}>
          {t(
            'Sirve más con varios procesos cerrados. Con pocos, la IA lo dirá.',
            'More useful with several closed processes. With few, AI will say so.',
          )}
        </Empty>
      ) : (
        <>
          {r.patterns.map((x, i) => (
            <Card key={i}>
              <div className="row" style={{ alignItems: 'start' }}>
                <p className="grow">{x.finding}</p>
                <Badge tone={conf[x.confidence][1]}>{conf[x.confidence][0]}</Badge>
              </div>
              {!!x.jobs.length && (
                <div className="chips">
                  {x.jobs.map((j) => (
                    <Link key={j} className="badge" href={`/p/${id}/jobs/${j}`}>
                      {j}
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          ))}
          {!!r.suggestions.length && (
            <Card title={t('Qué hacer', 'What to do')}>
              <div className="list">
                {r.suggestions.map((s, i) => (
                  <div key={i}>
                    <b>{s.action}</b>
                    {s.why && <div className="small muted">{s.why}</div>}
                  </div>
                ))}
              </div>
            </Card>
          )}
          {!!r.cannotConclude.length && (
            <Callout title={t('Lo que no se puede concluir', 'What cannot be concluded')}>
              <ul style={{ paddingLeft: 18 }}>
                {r.cannotConclude.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Callout>
          )}
        </>
      )}
    </>
  );
}

function MailTab() {
  const { id, t, jobs, reloadJobs } = usePerson(),
    toast = useToast();
  const [mails, setMails] = useState(''),
    [r, setR] = useState<MailResult | null>(null),
    [applied, setApplied] = useState<number[]>([]),
    [days, setDays] = useState(14);
  const name = (jid: string) => {
    const j = jobs?.find((x) => x.id === jid);
    return j ? `${j.title} · ${j.company}` : '';
  };
  const kinds: Record<string, string> = {
    rejection: t('Rechazo', 'Rejection'),
    interview: t('Entrevista', 'Interview'),
    assessment: t('Prueba', 'Assessment'),
    request: t('Solicitud', 'Request'),
    offer: t('Oferta', 'Offer'),
    acknowledgement: t('Acuse', 'Acknowledgement'),
    other: t('Otro', 'Other'),
  };
  const apply = async (i: number, e: MailResult['emails'][number], jobId: string) => {
    await api(`/${id}/mail-apply`, 'POST', { jobId, summary: e.summary, action: e.action, reason: e.reason });
    setApplied([...applied, i]);
    reloadJobs();
    toast(t('Aplicado a la postulación', 'Applied to the application'));
  };
  return (
    <>
      <Card title={t('Pegar correos', 'Paste emails')}>
        <p className="muted">
          {t(
            'Pegue uno o varios correos de reclutadores. La IA identifica a qué postulación corresponde cada uno y qué cambia.',
            'Paste one or more recruiter emails. AI identifies which application each belongs to and what changes.',
          )}
        </p>
        <textarea
          className="input"
          rows={6}
          aria-label={t('Correos', 'Emails')}
          value={mails}
          onChange={(e) => setMails(e.target.value)}
          placeholder={t(
            'Pegue aquí los correos (pueden ir varios seguidos)',
            'Paste emails here (several in a row is fine)',
          )}
        />
        <AiTask<MailResult>
          path={`/${id}`}
          task="mail"
          t={t}
          icon={Mail}
          label={t('Leer correos', 'Read emails')}
          body={() => ({ mails })}
          onResult={(x) => {
            setR(x);
            setApplied([]);
          }}
        />
      </Card>
      <Card
        title={t(
          'Buscar en su correo con el conector de Claude (beta)',
          'Search your inbox with the Claude connector (beta)',
        )}
      >
        <p className="muted small">
          {t(
            'Si en Claude tiene conectado Gmail u Outlook, Claude Code puede leer sus correos recientes sobre estas postulaciones. Solo se le permite leer: no envía, no borra ni etiqueta. Se ejecuta con su sesión de Claude Code. No se probó con un correo real.',
            'If Gmail or Outlook is connected in Claude, Claude Code can read your recent emails about these applications. It is only allowed to read: it does not send, delete or label. It runs with your Claude Code session. Not tested with a real inbox.',
          )}
        </p>
        <div className="row" style={{ alignItems: 'end' }}>
          <Field label={t('Últimos días', 'Last days')}>
            <select
              className="input"
              style={{ width: 120 }}
              value={days}
              onChange={(e) => setDays(+e.target.value)}
            >
              {[7, 14, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <MailConnector
            person={id}
            days={days}
            t={t}
            onResult={(x) => {
              setR(x);
              setApplied([]);
            }}
          />
        </div>
      </Card>
      {r && (
        <Card title={t('Correos detectados', 'Detected emails')}>
          {r.note && <Callout title={r.note} />}
          {!r.emails.length ? (
            <p className="muted">
              {t('No se encontraron correos de procesos de selección.', 'No recruiting emails found.')}
            </p>
          ) : (
            <div className="list">
              {r.emails.map((e, i) => (
                <EmailRow
                  key={i}
                  e={e}
                  done={applied.includes(i)}
                  kinds={kinds}
                  name={name}
                  jobs={jobs ?? []}
                  t={t}
                  onApply={(jid) => apply(i, e, jid)}
                />
              ))}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
function EmailRow({
  e,
  done,
  kinds,
  name,
  jobs,
  t,
  onApply,
}: {
  e: MailResult['emails'][number];
  done: boolean;
  kinds: Record<string, string>;
  name: (j: string) => string;
  jobs: { id: string; title: string; company: string }[];
  t: T;
  onApply: (jobId: string) => void;
}) {
  const [jid, setJid] = useState(e.jobId);
  const act =
    e.action === 'advance'
      ? t('Pasar a la siguiente etapa', 'Move to next step')
      : e.action === 'close'
        ? `${t('Cerrar como', 'Close as')} ${reasonLabel(e.reason || 'rejected', t).toLowerCase()}`
        : t('Solo guardar en el historial', 'Just save to history');
  return (
    <div className="stack-sm">
      <div className="row">
        <Badge
          tone={
            e.kind === 'rejection'
              ? 'danger'
              : e.kind === 'offer' || e.kind === 'interview'
                ? 'success'
                : 'info'
          }
        >
          {kinds[e.kind]}
        </Badge>
        <b className="grow">{e.summary}</b>
        {e.date && <span className="small muted">{e.date}</span>}
      </div>
      <div className="row">
        <select
          className="input"
          style={{ width: 'auto', minWidth: 260 }}
          aria-label={t('Postulación', 'Application')}
          value={jid}
          onChange={(x) => setJid(x.target.value)}
        >
          <option value="">{t('— Ninguna —', '— None —')}</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} · {j.company}
            </option>
          ))}
        </select>
        {done ? (
          <Badge tone="success" icon={Check}>
            {t('Aplicado', 'Applied')}
          </Badge>
        ) : (
          <Button size="sm" variant="primary" disabled={!jid} onClick={() => onApply(jid)}>
            {act}
          </Button>
        )}
      </div>
      {!e.jobId && (
        <span className="small muted">
          {t(
            'No se pudo asociar; elija la postulación si corresponde.',
            'Could not match; pick the application if it applies.',
          )}{' '}
          {name(jid)}
        </span>
      )}
    </div>
  );
}
function MailConnector({
  person,
  days,
  t,
  onResult,
}: {
  person: string;
  days: number;
  t: T;
  onResult: (r: MailResult) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <div className="stack-sm">
      <Button
        icon={Inbox}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            const r = await fetch(`/api/people/${person}/run/mail`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ connector: true, days, provider: 'claude' }),
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error);
            onResult(j);
          } catch (e) {
            setError((e as Error).message);
          }
          setBusy(false);
        }}
      >
        {t('Buscar en mi correo', 'Search my inbox')}
      </Button>
      {error && <Callout tone="danger" title={error} />}
    </div>
  );
}

type JobI = { id: string; meta: { title: string; company: string }; interview: Interview | null };
const CRITERIA = ['salary', 'benefits', 'growth', 'mode', 'team', 'stability'] as const;
function Offers() {
  const { id, t, jobs } = usePerson();
  const candidates = (jobs ?? []).filter((j) => j.appliedAt);
  const [list, setList] = useState<JobI[] | null>(null),
    [pick, setPick] = useState(''),
    [ai, setAi] = useState<OffersResult | null>(null);
  const load = useCallback(async () => {
    const all = await Promise.all(candidates.map((j) => api<JobI>(`/${id}/jobs/${j.id}`)));
    setList(all.filter((x) => x.interview?.offerDetails || x.interview?.offer));
  }, [id, candidates.length]); // eslint-disable-line
  useEffect(() => {
    void load();
  }, [load]);
  const add = async () => {
    if (!pick) return;
    const j = await api<JobI>(`/${id}/jobs/${pick}`);
    const iv = Interview.parse(j.interview ?? {});
    await api(`/${id}/jobs/${pick}/interview`, 'PUT', { ...iv, offerDetails: OfferDetails.parse({}) });
    setPick('');
    await load();
  };
  const crit: Record<string, string> = {
    salary: t('Salario', 'Salary'),
    benefits: t('Beneficios', 'Benefits'),
    growth: t('Crecimiento', 'Growth'),
    mode: t('Modalidad', 'Work mode'),
    team: t('Equipo y cultura', 'Team and culture'),
    stability: t('Estabilidad', 'Stability'),
  };
  if (list === null) return <Skeleton h={200} />;
  const free = candidates.filter((c) => !list.some((x) => x.id === c.id));
  return (
    <>
      <Card title={t('Comparar ofertas', 'Compare offers')}>
        <p className="muted">
          {t(
            'Anote cada oferta y califique lo que a usted le importa (0 a 5). La comparación es suya; la IA solo ayuda a ver pros, contras y qué preguntar.',
            'Write down each offer and rate what matters to you (0 to 5). The comparison is yours; AI only helps see pros, cons and what to ask.',
          )}
        </p>
        <div className="row">
          <select
            className="input"
            style={{ width: 'auto', minWidth: 280 }}
            aria-label={t('Postulación con oferta', 'Application with offer')}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">{t('Agregar una oferta de…', 'Add an offer from…')}</option>
            {free.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.company}
              </option>
            ))}
          </select>
          <Button disabled={!pick} onClick={add}>
            {t('Agregar', 'Add')}
          </Button>
        </div>
      </Card>
      {!list.length ? (
        <Empty icon={Scale} title={t('Sin ofertas para comparar', 'No offers to compare')}>
          {t('Cuando reciba una oferta, agréguela aquí.', 'When you get an offer, add it here.')}
        </Empty>
      ) : (
        <>
          <div
            className="grid"
            style={{ gridTemplateColumns: `repeat(${Math.min(list.length, 3)},minmax(0,1fr))` }}
          >
            {list.map((j) => (
              <OfferCard key={j.id} person={id} j={j} crit={crit} t={t} />
            ))}
          </div>
          {list.length > 1 && (
            <Card>
              <AiTask<OffersResult>
                path={`/${id}`}
                task="offers"
                t={t}
                icon={Scale}
                variant="secondary"
                refine={!!ai}
                label={t('Comparar con IA', 'Compare with AI')}
                onResult={setAi}
              />
              {ai && (
                <div className="stack-sm">
                  <p style={{ whiteSpace: 'pre-line' }}>{ai.summary}</p>
                  {ai.offers.map((o) => (
                    <div key={o.jobId}>
                      <b>{list.find((x) => x.id === o.jobId)?.meta.company ?? o.jobId}</b>
                      <ul style={{ paddingLeft: 18 }}>
                        {o.pros.map((x) => (
                          <li key={x}>✓ {x}</li>
                        ))}
                        {o.cons.map((x) => (
                          <li key={x}>✕ {x}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {!!ai.questions.length && (
                    <Callout title={t('Preguntar antes de decidir', 'Ask before deciding')}>
                      <ul style={{ paddingLeft: 18 }}>
                        {ai.questions.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </Callout>
                  )}
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </>
  );
}
function OfferCard({ person, j, crit, t }: { person: string; j: JobI; crit: Record<string, string>; t: T }) {
  const [iv, setIv] = useState(() => Interview.parse(j.interview ?? {})),
    o = iv.offerDetails ?? OfferDetails.parse({});
  const save = useAutosave(iv, (v) => api(`/${person}/jobs/${j.id}/interview`, 'PUT', v));
  const set = (v: Partial<OfferDetails>) => setIv({ ...iv, offerDetails: { ...o, ...v } });
  const rated = CRITERIA.filter((c) => (o.ratings[c] ?? 0) > 0),
    avg = rated.length ? rated.reduce((a, c) => a + o.ratings[c], 0) / rated.length : 0;
  return (
    <Card
      title={
        <Link href={`/p/${person}/jobs/${j.id}`} style={{ color: 'inherit' }}>
          {j.meta.company}
        </Link>
      }
      action={<SaveState {...save} t={t} />}
    >
      <p className="small muted">{j.meta.title}</p>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <Field label={t('Salario', 'Salary')}>
          <input
            className="input"
            inputMode="numeric"
            value={o.salary ?? ''}
            onChange={(e) =>
              set({
                salary: e.target.value.trim() ? Number(e.target.value.replace(/[^\d.]/g, '')) || 0 : null,
              })
            }
          />
        </Field>
        <Field label={t('Moneda', 'Currency')}>
          <select
            className="input"
            value={o.currency}
            onChange={(e) => set({ currency: e.target.value as 'CRC' })}
          >
            <option>CRC</option>
            <option>USD</option>
            <option>EUR</option>
          </select>
        </Field>
        <Field label={t('Período', 'Period')}>
          <select
            className="input"
            value={o.period}
            onChange={(e) => set({ period: e.target.value as 'month' })}
          >
            <option value="month">{t('Mensual', 'Monthly')}</option>
            <option value="year">{t('Anual', 'Yearly')}</option>
          </select>
        </Field>
      </div>
      <Field label={t('Bonos y beneficios', 'Bonuses and benefits')}>
        <textarea
          className="input"
          rows={2}
          value={o.benefits}
          onChange={(e) => set({ benefits: e.target.value })}
          placeholder={t('Aguinaldo, seguro, asociación solidarista, acciones…', 'Bonus, insurance, equity…')}
        />
      </Field>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('Modalidad', 'Work mode')}>
          <select
            className="input"
            value={o.mode}
            onChange={(e) => set({ mode: e.target.value as 'remote' })}
          >
            <option value="">—</option>
            <option value="remote">{t('Remoto', 'Remote')}</option>
            <option value="hybrid">{t('Híbrido', 'Hybrid')}</option>
            <option value="onsite">{t('Presencial', 'On-site')}</option>
          </select>
        </Field>
        <Field label={t('Responder antes de', 'Answer by')}>
          <input
            className="input"
            type="date"
            value={o.deadline}
            onChange={(e) => set({ deadline: e.target.value })}
          />
        </Field>
      </div>
      <div className="stack-sm">
        {CRITERIA.map((c) => (
          <div key={c} className="row" style={{ flexWrap: 'nowrap' }}>
            <span className="small grow">{crit[c]}</span>
            <input
              type="range"
              min={0}
              max={5}
              value={o.ratings[c] ?? 0}
              aria-label={crit[c]}
              onChange={(e) => set({ ratings: { ...o.ratings, [c]: +e.target.value } })}
            />
            <b className="small" style={{ width: 14 }}>
              {o.ratings[c] ?? 0}
            </b>
          </div>
        ))}
      </div>
      <p className="small">
        <b>
          {t('Su promedio', 'Your average')}: {avg ? avg.toFixed(1) : '—'}
        </b>{' '}
        <span className="muted">· {t('de lo que calificó', 'of what you rated')}</span>
      </p>
      <Field label={t('Notas', 'Notes')}>
        <textarea
          className="input"
          rows={2}
          value={o.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </Field>
    </Card>
  );
}

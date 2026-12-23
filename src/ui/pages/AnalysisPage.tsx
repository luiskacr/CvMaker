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
} from '../../core/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T, jsonHeaders } from '../api.ts';
import { useMarkets } from '../markets.ts';
import { currencyOptions } from '../format.ts';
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
      <PageHeader title={t('common.analysis')} description={t('analysisPage.howYourSearchIsGoingWhat')} />
      <Tabs
        label={t('analysisPage.analysisSections')}
        value={tab}
        onChange={(k) => router.replace(k === 'metrics' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['metrics', t('analysisPage.metrics'), BarChart3],
          ['patterns', t('analysisPage.patterns'), Sparkles],
          ['mail', t('common.emails'), Mail],
          ['offers', t('analysisPage.offers'), Scale],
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
/** Single-color horizontal bars with the value at the end (see the chart rules in docs/design.md). */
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
          {t('analysisPage.table')}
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
    saved: t('analysisPage.saved'),
    applied: t('analysisPage.applied'),
    responded: t('analysisPage.gotAResponse'),
    interview: t('analysisPage.interviewed'),
    offer: t('analysisPage.offer'),
  } as Record<string, string>;
  const applied = m.funnel.find((x) => x.key === 'applied')?.value ?? 0;
  if (!applied)
    return (
      <Empty icon={BarChart3} title={t('analysisPage.noApplicationsSentYet')}>
        {t('analysisPage.logYourApplicationsInJobsTracking')}
      </Empty>
    );
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—');
  return (
    <>
      {applied < 10 && (
        <Callout
          tone="info"
          title={t('analysisPage.withApplicationsSentPercentagesDescribeThey', { applied })}
        />
      )}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
        {(
          [
            [applied, t('analysisPage.applied')],
            [pct(m.funnel[2].value, applied), t('analysisPage.responseRate')],
            [pct(m.funnel[3].value, applied), t('analysisPage.reachInterview')],
            [
              m.responseDays === null
                ? '—'
                : `${m.responseDays.toLocaleString(lang, { maximumFractionDigits: 1 })} ${t('analysisPage.days')}`,
              t('analysisPage.firstResponseMedian'),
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
          label={t('analysisPage.whereYourProcessesStop')}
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
            label={t('analysisPage.responseByChannel')}
            rows={m.channels.map((c) => ({
              label: c.channel,
              value: c.responded,
              note: `${t('common.of')} ${c.applied} · ${pct(c.responded, c.applied)}`,
            }))}
            max={Math.max(...m.channels.map((c) => c.applied))}
          />
        </Card>
        <Card>
          {m.reasons.length ? (
            <Bars
              t={t}
              label={t('analysisPage.howTheyClosed')}
              rows={m.reasons.map((r) => ({ label: reasonLabel(r.reason, t), value: r.count }))}
            />
          ) : (
            <p className="muted">{t('analysisPage.noClosedProcessesYet')}</p>
          )}
        </Card>
      </div>
      <Card>
        <Bars
          t={t}
          label={t('analysisPage.applicationsPerWeekLast12')}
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
    low: [t('analysisPage.lowConfidence'), ''],
    medium: [t('analysisPage.mediumConfidence'), 'warning'],
    high: [t('analysisPage.highConfidence'), 'success'],
  } as const;
  return (
    <>
      <Card title={t('analysisPage.whatRepeatsInYourSearch')}>
        <p className="muted">{t('analysisPage.aiReviewsYourProcessesStagesChannels')}</p>
        <AiTask<PatternsResult>
          path={`/${id}`}
          task="patterns"
          t={t}
          icon={Sparkles}
          variant={r ? 'secondary' : 'primary'}
          refine={!!r}
          label={r ? t('common.searchAgain') : t('analysisPage.findPatterns')}
          onResult={(patterns) => patch({ patterns })}
        />
      </Card>
      {!r ? (
        <Empty icon={Search} title={t('common.noAnalysisYet')}>
          {t('analysisPage.moreUsefulWithSeveralClosedProcesses')}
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
            <Card title={t('common.whatToDo')}>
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
            <Callout title={t('analysisPage.whatCannotBeConcluded')}>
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
    rejection: t('common.rejection'),
    interview: t('common.interview'),
    assessment: t('common.assessment'),
    request: t('common.request'),
    offer: t('common.offer'),
    acknowledgement: t('analysisPage.acknowledgement'),
    other: t('common.other'),
  };
  const apply = async (i: number, e: MailResult['emails'][number], jobId: string) => {
    await api(`/${id}/mail-apply`, 'POST', { jobId, summary: e.summary, action: e.action, reason: e.reason });
    setApplied([...applied, i]);
    reloadJobs();
    toast(t('analysisPage.appliedToTheApplication'));
  };
  return (
    <>
      <Card title={t('analysisPage.pasteEmails')}>
        <p className="muted">{t('analysisPage.pasteOneOrMoreRecruiterEmails')}</p>
        <textarea
          className="input"
          rows={6}
          aria-label={t('common.emails')}
          value={mails}
          onChange={(e) => setMails(e.target.value)}
          placeholder={t('analysisPage.pasteEmailsHereSeveralInA')}
        />
        <AiTask<MailResult>
          path={`/${id}`}
          task="mail"
          t={t}
          icon={Mail}
          label={t('analysisPage.readEmails')}
          body={() => ({ mails })}
          onResult={(x) => {
            setR(x);
            setApplied([]);
          }}
        />
      </Card>
      <Card title={t('analysisPage.searchYourInboxWithTheClaude')}>
        <p className="muted small">{t('analysisPage.ifGmailOrOutlookIsConnected')}</p>
        <div className="row" style={{ alignItems: 'end' }}>
          <Field label={t('analysisPage.lastDays')}>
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
        <Card title={t('analysisPage.detectedEmails')}>
          {r.note && <Callout title={r.note} />}
          {!r.emails.length ? (
            <p className="muted">{t('analysisPage.noRecruitingEmailsFound')}</p>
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
      ? t('analysisPage.moveToNextStep')
      : e.action === 'close'
        ? `${t('common.closeAs')} ${reasonLabel(e.reason || 'rejected', t).toLowerCase()}`
        : t('analysisPage.justSaveToHistory');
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
          aria-label={t('analysisPage.application')}
          value={jid}
          onChange={(x) => setJid(x.target.value)}
        >
          <option value="">{t('analysisPage.none')}</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title} · {j.company}
            </option>
          ))}
        </select>
        {done ? (
          <Badge tone="success" icon={Check}>
            {t('analysisPage.applied2')}
          </Badge>
        ) : (
          <Button size="sm" variant="primary" disabled={!jid} onClick={() => onApply(jid)}>
            {act}
          </Button>
        )}
      </div>
      {!e.jobId && (
        <span className="small muted">
          {t('analysisPage.couldNotMatchPickTheApplication')} {name(jid)}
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
              headers: jsonHeaders(),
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
        {t('analysisPage.searchMyInbox')}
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
    salary: t('common.salary'),
    benefits: t('analysisPage.benefits'),
    growth: t('analysisPage.growth'),
    mode: t('common.workMode'),
    team: t('analysisPage.teamAndCulture'),
    stability: t('analysisPage.stability'),
  };
  if (list === null) return <Skeleton h={200} />;
  const free = candidates.filter((c) => !list.some((x) => x.id === c.id));
  return (
    <>
      <Card title={t('analysisPage.compareOffers')}>
        <p className="muted">{t('analysisPage.writeDownEachOfferAndRate')}</p>
        <div className="row">
          <select
            className="input"
            style={{ width: 'auto', minWidth: 280 }}
            aria-label={t('analysisPage.applicationWithOffer')}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">{t('analysisPage.addAnOfferFrom')}</option>
            {free.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.company}
              </option>
            ))}
          </select>
          <Button disabled={!pick} onClick={add}>
            {t('common.add')}
          </Button>
        </div>
      </Card>
      {!list.length ? (
        <Empty icon={Scale} title={t('analysisPage.noOffersToCompare')}>
          {t('analysisPage.whenYouGetAnOfferAdd')}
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
                label={t('analysisPage.compareWithAi')}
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
                    <Callout title={t('analysisPage.askBeforeDeciding')}>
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
  const { d, lang } = usePerson(),
    { byId } = useMarkets();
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
        <Field label={t('common.salary')}>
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
        <Field label={t('common.currency')}>
          <select className="input" value={o.currency} onChange={(e) => set({ currency: e.target.value })}>
            {currencyOptions(lang, [o.currency, ...d.config.markets.map((m) => byId(m)?.currency ?? '')]).map(
              ([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ),
            )}
          </select>
        </Field>
        <Field label={t('common.period')}>
          <select
            className="input"
            value={o.period}
            onChange={(e) => set({ period: e.target.value as 'month' })}
          >
            <option value="month">{t('common.monthly')}</option>
            <option value="year">{t('common.yearly')}</option>
          </select>
        </Field>
      </div>
      <Field label={t('analysisPage.bonusesAndBenefits')}>
        <textarea
          className="input"
          rows={2}
          value={o.benefits}
          onChange={(e) => set({ benefits: e.target.value })}
          placeholder={t('analysisPage.bonusInsuranceEquity')}
        />
      </Field>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Field label={t('common.workMode')}>
          <select
            className="input"
            value={o.mode}
            onChange={(e) => set({ mode: e.target.value as 'remote' })}
          >
            <option value="">—</option>
            <option value="remote">{t('common.remote')}</option>
            <option value="hybrid">{t('common.hybrid')}</option>
            <option value="onsite">{t('common.onSite')}</option>
          </select>
        </Field>
        <Field label={t('analysisPage.answerBy')}>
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
          {t('analysisPage.yourAverage')}: {avg ? avg.toFixed(1) : '—'}
        </b>{' '}
        <span className="muted">· {t('analysisPage.ofWhatYouRated')}</span>
      </p>
      <Field label={t('common.notes')}>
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

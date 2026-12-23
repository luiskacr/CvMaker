'use client';
import { languageInfo, LANGUAGES } from '../../core/i18n.ts';
import {
  Archive,
  ArrowLeft,
  Library,
  Bot,
  ExternalLink,
  FileText,
  Gauge,
  ListChecks,
  Mail,
  MessagesSquare,
  RotateCcw,
  ScrollText,
  Search,
  Trash2,
} from 'lucide-react';
import { useAiMode } from '../ai.tsx';
import { Chat } from '../Chat.tsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Application as AppSchema,
  stage,
  type Application,
  type Cv,
  type Interview,
  type Issue,
  type JobMeta,
  type JobResult,
  type MessagesResult,
} from '../../core/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import { Editor } from '../Editor.tsx';
import {
  Badge,
  Button,
  Callout,
  Card,
  CopyButton,
  Dialog,
  Empty,
  Field,
  Skeleton,
  SplitBar,
  StatusIcon,
  Tabs,
  useAutosave,
  useConfirm,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { languageLabel, stageLabel, stageTone, say } from '../format.ts';
import { InterviewTab } from './InterviewTab.tsx';
import { Track } from './Track.tsx';
import { statusParts } from './JobsPage.tsx';

type Job = {
  id: string;
  meta: JobMeta;
  text: string;
  analysis: JobResult | null;
  cv: Cv | null;
  messages: MessagesResult | null;
  application: Application | null;
  interview: Interview | null;
  exports: string[];
  issues: Issue[];
};
type Tab = 'fit' | 'cv' | 'messages' | 'track' | 'interview' | 'assistant' | 'job';

export function JobPage({ job: jid }: { job: string }) {
  const { id, t, lang, reloadJobs } = usePerson(),
    router = useRouter();
  const [job, setJob] = useState<Job | null>(null),
    [error, setError] = useState(''),
    [tab, setTab] = useState<Tab>('fit');
  const [ask, confirmNode] = useConfirm();
  const [cancelling, setCancelling] = useState(false),
    [why, setWhy] = useState(''),
    [ver, setVer] = useState(0);
  const base = `/${id}/jobs/${jid}`;
  const load = useCallback(
    () =>
      api<Job>(base).then(
        (j) => {
          setJob(j);
          if (j.application?.appliedAt) setTab((x) => (x === 'fit' ? 'track' : x));
        },
        (e) => setError(e.message),
      ),
    [base],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const keepCv = useCallback((cv: Cv) => setJob((j) => j && { ...j, cv }), []);
  if (error)
    return (
      <div className="page">
        <Callout tone="danger" title={error} />
        <Link href={`/p/${id}/jobs`}>← {t('common.jobs')}</Link>
      </div>
    );
  if (!job)
    return (
      <div className="page">
        <Skeleton h={30} w={300} />
        <Skeleton h={200} />
      </div>
    );
  const reqs = new Map(job.analysis?.requirements.map((r) => [r.id, r.text]));
  // Cancelling does not delete: it stays in the history, with a reason, and can be reopened.
  const setClosed = async (closed: Application['closed']) => {
    const a = job.application ?? AppSchema.parse({}),
      at = new Date().toISOString();
    const next = {
      ...a,
      closed,
      events: [
        ...a.events,
        {
          id: Math.random().toString(36).slice(2, 10),
          at,
          type: closed ? ('closed' as const) : ('reopened' as const),
          text: closed
            ? `${t('common.cancelled')}${closed.note ? `: ${closed.note}` : ''}`
            : t('common.jobReopened'),
        },
      ],
    };
    await api(`${base}/application`, 'PUT', next);
    setJob({ ...job, application: next });
    setVer((v) => v + 1);
    reloadJobs();
    setCancelling(false);
    setWhy('');
  };
  const isClosed = !!job.application?.closed;
  const cancelDialog = (
    <Dialog
      open={cancelling}
      onClose={() => setCancelling(false)}
      title={t('jobPage.cancelJob')}
      description={t('jobPage.itIsNotDeletedItStays')}
      footer={
        <>
          <Button onClick={() => setCancelling(false)}>{t('jobPage.back')}</Button>
          <Button
            variant="primary"
            icon={Archive}
            onClick={() => setClosed({ reason: 'cancelled', at: new Date().toISOString(), note: why.trim() })}
          >
            {t('jobPage.cancelJob')}
          </Button>
        </>
      }
    >
      <Field label={t('jobPage.reasonOptional')}>
        <input
          className="input"
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder={t('jobPage.eGSalaryDidNotFit')}
        />
      </Field>
    </Dialog>
  );
  const remove = async () => {
    if (
      await ask({
        title: t('jobPage.deleteJob'),
        body: t('jobPage.willBeMovedToThisPerson', { title: job.meta.title }),
        ok: t('common.delete'),
        cancel: t('common.cancel'),
      })
    ) {
      await api(base, 'DELETE');
      reloadJobs();
      router.push(`/p/${id}/jobs`);
    }
  };
  const header = (wide: boolean) => (
    <div style={{ padding: wide ? '20px 32px 0' : 0, display: 'grid', gap: 12 }}>
      <Link href={`/p/${id}/jobs`} className="muted small row" style={{ textDecoration: 'none', gap: 4 }}>
        <ArrowLeft size={14} aria-hidden />
        {t('common.jobs')}
      </Link>
      <div className="ph">
        <div>
          <div className="row">
            <h1>{job.meta.title || t('jobPage.untitledJob')}</h1>
            <Badge tone={stageTone(stage(job.application))}>{stageLabel(stage(job.application), t)}</Badge>
          </div>
          <p>{[job.meta.company, job.analysis?.location].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="row">
          {job.meta.url && (
            <a className="btn secondary" href={job.meta.url} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              {t('jobPage.viewJob')}
            </a>
          )}
          {isClosed ? (
            <Button icon={RotateCcw} onClick={() => setClosed(null)}>
              {t('common.reopen')}
            </Button>
          ) : (
            <Button icon={Archive} onClick={() => setCancelling(true)}>
              {t('jobPage.cancelJob')}
            </Button>
          )}
          <Button variant="danger" icon={Trash2} onClick={remove}>
            {t('common.delete')}
          </Button>
        </div>
      </div>
      <Tabs
        label={t('jobPage.jobSections')}
        value={tab}
        onChange={setTab}
        items={[
          ['fit', t('jobPage.fit'), Gauge],
          ['cv', t('jobPage.tailoredCv'), FileText],
          ['messages', t('jobPage.messages'), Mail],
          ['track', t('jobPage.tracking'), ListChecks],
          ['interview', t('common.interview'), MessagesSquare],
          ['assistant', t('common.assistant'), Bot],
          ['job', t('jobPage.jobPost'), ScrollText],
        ]}
      />
    </div>
  );
  if (tab === 'cv' && job.cv)
    return (
      <div className="page full" style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
        {header(true)}
        <div style={{ flex: 1, minHeight: 0 }}>
          <Editor
            key={job.cv.language}
            base={base}
            initial={job.cv}
            t={t}
            task="tailor"
            requirements={reqs}
            onSaved={keepCv}
            onRebuild={() => setJob({ ...job, cv: null })}
            rebuildLabel={t('jobPage.startOver')}
          />
        </div>
        <div className="row" style={{ position: 'fixed', bottom: 16, left: 260, zIndex: 20 }}>
          <Button
            icon={Library}
            onClick={async () => {
              const r = await api<{ id: string }>(`/${id}/docs`, 'POST', {
                name: `CV_${job.cv!.language.toUpperCase()}_to_${(job.meta.company || job.meta.title).replace(/\s+/g, '_')}`,
                kind: 'cv',
                from: `job:${jid}`,
              });
              router.push(`/p/${id}/cv/${r.id}`);
            }}
          >
            {t('jobPage.saveToLibrary')}
          </Button>
        </div>
        {confirmNode}
        {cancelDialog}
      </div>
    );
  return (
    <div className="page">
      {header(false)}
      <div className="stack">
        {tab === 'fit' && (
          <Fit
            job={job}
            base={base}
            t={t}
            onJob={(a, issues) =>
              setJob({
                ...job,
                analysis: a,
                issues,
                meta: {
                  ...job.meta,
                  title: job.meta.title || a.title,
                  company: job.meta.company || a.company,
                },
              })
            }
            reload={reloadJobs}
            goCv={() => setTab('cv')}
            goTab={setTab}
          />
        )}
        {tab === 'cv' && (
          <CreateCv
            job={job}
            base={base}
            t={t}
            onCv={(cv) => {
              setJob({ ...job, cv });
              reloadJobs();
            }}
          />
        )}
        {tab === 'messages' && (
          <Messages job={job} base={base} t={t} onDone={(m) => setJob({ ...job, messages: m })} />
        )}
        {tab === 'track' && (
          <Track
            key={ver}
            base={base}
            meta={job.meta}
            exports={job.exports}
            initial={job.application}
            t={t}
            onChange={() => {
              reloadJobs();
              api<Job>(base).then((j) =>
                setJob((cur) => cur && { ...cur, application: j.application, exports: j.exports }),
              );
            }}
          />
        )}
        {tab === 'interview' && (
          <InterviewTab
            language={job.analysis?.language ?? lang}
            base={base}
            initial={job.interview}
            stepName={job.application?.steps[job.application.current]?.name ?? ''}
            t={t}
          />
        )}
        {tab === 'assistant' && (
          <Chat
            person={id}
            scope={`job-${jid}`}
            t={t}
            intro={t('jobPage.assistantForThisJob')}
            starters={[
              t('jobPage.howWellDoIFitAnd'),
              t('jobPage.whatShouldIDoNowWith'),
              t('jobPage.whatMightTheyAskInThe'),
              t('jobPage.helpMeReplyToTheLast'),
            ]}
          />
        )}
        {tab === 'job' && <Post job={job} base={base} t={t} onMeta={(meta) => setJob({ ...job, meta })} />}
      </div>
      {confirmNode}
      {cancelDialog}
    </div>
  );
}

function Fit({
  job,
  base,
  t,
  onJob,
  reload,
  goCv,
  goTab,
}: {
  job: Job;
  base: string;
  t: T;
  onJob: (a: JobResult, i: Issue[]) => void;
  reload: () => void;
  goCv: () => void;
  goTab: (tab: Tab) => void;
}) {
  const { d, lang } = usePerson(),
    a = job.analysis;
  const [aiMode] = useAiMode();
  const ev = useMemo(() => {
    const m = new Map<string, string>();
    d.profile.experience.forEach((x) => {
      m.set(x.id, `${x.title}, ${x.company}`);
      x.bullets.forEach((b) => m.set(b.id, b.text));
    });
    d.profile.education.forEach((x) => m.set(x.id, `${x.degree}, ${x.school}`));
    d.profile.projects.forEach((x) => {
      m.set(x.id, x.name);
      x.bullets.forEach((b) => m.set(b.id, b.text));
    });
    [...d.profile.skills, ...d.profile.certifications, ...d.profile.languages].forEach((x) =>
      m.set(x.id, `${x.label}: ${x.text}`),
    );
    return m;
  }, [d.profile]);
  const task = (
    <AiTask<{ analysis: JobResult; issues: Issue[] }>
      path={base}
      task="job"
      t={t}
      refine={!!a}
      icon={Search}
      variant={a ? 'secondary' : 'primary'}
      label={a ? t('common.analyzeAgain') : t('jobPage.analyzeJob')}
      onResult={(r) => {
        onJob(r.analysis, r.issues);
        reload();
      }}
    />
  );
  if (!a)
    return (
      <Empty
        icon={Gauge}
        title={t('jobPage.isItAFit')}
        action={
          aiMode === 'off' ? (
            <div className="row" style={{ justifyContent: 'center' }}>
              <Button icon={FileText} onClick={() => goTab('job')}>
                {t('jobPage.readPosting')}
              </Button>
              <Button variant="primary" icon={ListChecks} onClick={() => goTab('track')}>
                {t('jobPage.logApplication')}
              </Button>
            </div>
          ) : (
            <div style={{ justifySelf: 'stretch', textAlign: 'left' }}>{task}</div>
          )
        }
      >
        {aiMode === 'off' ? t('jobPage.fitWithoutAi') : t('jobPage.aiSeparatesTheRequirementsAndCompares')}
      </Empty>
    );
  const label = {
    meets: t('common.evidence'),
    partial: t('common.partial'),
    missing: t('jobPage.notFoundInYourProfile'),
    unknown: t('common.toConfirm'),
  };
  const count = (k: 'essential' | 'nice') =>
    Object.fromEntries(
      (['meets', 'partial', 'missing', 'unknown'] as const).map((s) => [
        s,
        a.requirements.filter((r) => r.kind === k && r.status === s).length,
      ]),
    ) as Record<'meets' | 'partial' | 'missing' | 'unknown', number>;
  const tone = { apply: 'success', referral: 'info', skip: 'danger' } as const;
  const title = {
    apply: t('jobPage.recommendationApply'),
    referral: t('jobPage.recommendationFindAReferral'),
    skip: t('jobPage.recommendationSkip'),
  };
  const group = (k: 'essential' | 'nice', name: string) => {
    const list = a.requirements.filter((r) => r.kind === k);
    return (
      !!list.length && (
        <Card title={name}>
          <SplitBar label={name} parts={statusParts(count(k), t)} />
          <div className="list">
            {list.map((r) => (
              <div key={r.id} className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                <StatusIcon status={r.status} label={label[r.status]} />
                <div className="grow stack-sm" style={{ gap: 2 }}>
                  <span>{r.text}</span>
                  {r.evidence
                    .filter((e) => ev.has(e))
                    .map((e) => (
                      <span key={e} className="small muted">
                        ↳ {ev.get(e)}
                      </span>
                    ))}
                  {r.note && <span className="small muted">{r.note}</span>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )
    );
  };
  return (
    <>
      <Callout tone={tone[a.decision.value]} title={title[a.decision.value]}>
        {a.decision.why}
      </Callout>
      {a.remote.fitsMarket === 'no' && (
        <Callout tone="danger" title={t('jobPage.youMayNotBeAbleTo')}>
          {a.remote.regions}
        </Callout>
      )}
      {job.issues.map((i) => (
        <Callout key={JSON.stringify(i)} tone="warning" title={say(t, i)} />
      ))}
      {a.summary && <p>{a.summary}</p>}
      <div className="grid">
        {(
          [
            [
              t('common.workMode'),
              {
                onsite: t('common.onSite'),
                hybrid: t('common.hybrid'),
                remote: t('common.remote'),
                unknown: t('jobPage.notStated'),
              }[a.remote.mode] + (a.remote.regions ? ` · ${a.remote.regions}` : ''),
            ],
            [t('common.level'), a.seniority || '—'],
            [t('common.salary'), a.salary || t('jobPage.notStated')],
            [t('common.language'), languageLabel(a.language, lang)],
          ] as const
        ).map(([l, v]) => (
          <div className="card stack-sm" style={{ padding: 14, gap: 2 }} key={l}>
            <span className="small muted">{l}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {group('essential', t('common.mustHaveRequirements'))}
      {group('nice', t('jobPage.niceToHave'))}
      <p className="muted small">{t('jobPage.notFoundMeansItIsNot')}</p>
      {!!a.keywords.length && (
        <Card title={t('common.keywords')}>
          <p className="muted small">{t('jobPage.useThemInYourCvOnly')}</p>
          <div className="chips">
            {a.keywords.map((k) => (
              <Badge key={k.term} tone={k.found ? 'success' : ''}>
                {k.found ? '✓ ' : ''}
                {k.term}
              </Badge>
            ))}
          </div>
        </Card>
      )}
      {!!a.knockouts.length && (
        <Card title={t('jobPage.likelyScreeningQuestions')}>
          <p className="muted small">{t('jobPage.veryFastRejectionsUsuallyComeFrom')}</p>
          <ul style={{ paddingLeft: 18 }}>
            {a.knockouts.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <div className="row between">
          <div>
            <h2>{t('jobPage.nextStep')}</h2>
            <p className="muted">{t('jobPage.tailorYourCvToThisJob')}</p>
          </div>
          <Button variant="primary" icon={FileText} onClick={goCv}>
            {t('jobPage.goToTailoredCv')}
          </Button>
        </div>
      </Card>
      <Card>{task}</Card>
    </>
  );
}

function CreateCv({ job, base, t, onCv }: { job: Job; base: string; t: T; onCv: (cv: Cv) => void }) {
  const { d } = usePerson();
  const { id } = usePerson();
  const [lang, setLang] = useState<string>(job.analysis?.language ?? d.cv?.language ?? d.config.cvLanguage),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [lib, setLib] = useState<{ id: string; name: string; kind: string; language: string }[]>([]),
    [from, setFrom] = useState('general');
  useEffect(() => {
    api<typeof lib>(`/${id}/docs`).then(
      (l) => setLib(l.filter((x) => x.kind === 'cv')),
      () => {},
    );
  }, [id]);
  const translate = (lib.find((x) => x.id === from)?.language ?? d.cv?.language) !== lang;
  return (
    <Card title={t('jobPage.createACvForThisJob')}>
      <p>{t('jobPage.aSeparateCopyIsCreatedYour')}</p>
      {!job.analysis && <Callout tone="warning" title={t('jobPage.analyzeTheJobFirstSoAi')} />}
      {lib.length > 0 && (
        <Field label={t('common.startFrom')} hint={t('jobPage.pickTheLibraryVersionClosestTo')}>
          <select
            className="input"
            style={{ maxWidth: 320 }}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              const x = lib.find((y) => y.id === e.target.value);
              if (x?.language) setLang(x.language);
            }}
          >
            {lib.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.language.toUpperCase()})
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field
        label={t('common.cvLanguage')}
        hint={
          job.analysis
            ? t('jobPage.theJobIsIn', { language: languageLabel(job.analysis.language, lang) })
            : undefined
        }
      >
        <select
          className="input"
          style={{ maxWidth: 240 }}
          value={lang}
          onChange={(e) => setLang(e.target.value)}
        >
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {languageInfo(l).name}
            </option>
          ))}
        </select>
      </Field>
      {translate && (
        <Callout title={t('jobPage.itWillBeTranslated')}>{t('jobPage.itStartsFromYourProfileWith')}</Callout>
      )}
      {error && <Callout tone="danger" title={error} />}
      <div>
        <Button
          variant="primary"
          loading={busy}
          disabled={!d.profile.contact.name}
          onClick={async () => {
            setBusy(true);
            try {
              onCv((await api<{ cv: Cv }>(`${base}/cv-create`, 'POST', { language: lang, from })).cv);
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          {t('jobPage.createTailoredCv')}
        </Button>
      </div>
    </Card>
  );
}

function Messages({
  job,
  base,
  t,
  onDone,
}: {
  job: Job;
  base: string;
  t: T;
  onDone: (m: MessagesResult) => void;
}) {
  const { id: pid } = usePerson(),
    router = useRouter();
  const [q, setQ] = useState(''),
    m = job.messages;
  const block = (title: string, text: string, limit?: number) =>
    !!text && (
      <Card
        title={title}
        action={<CopyButton text={text} label={t('common.copy')} done={t('common.copied')} />}
      >
        <p style={{ whiteSpace: 'pre-line' }}>{text}</p>
        <p
          className={`small ${limit && text.length > limit ? '' : 'muted'}`}
          style={limit && text.length > limit ? { color: 'var(--danger)' } : undefined}
        >
          {text.length}
          {limit ? ` / ${limit}` : ''} {t('common.characters')}
        </p>
      </Card>
    );
  return (
    <>
      <Card title={t('jobPage.applicationTexts')}>
        <p className="muted">{t('jobPage.recruiterMessageConnectionNoteCoverLetter')}</p>
        <Field
          label={t('jobPage.applicationFormQuestionsOptional')}
          hint={t('jobPage.pasteTheOpenQuestionsFromThe')}
        >
          <textarea className="input" rows={3} value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        {!job.analysis ? (
          <Callout tone="warning" title={t('jobPage.analyzeTheJobFirst')} />
        ) : (
          <AiTask<MessagesResult>
            path={base}
            task="messages"
            t={t}
            refine={!!m}
            icon={Mail}
            variant={m ? 'secondary' : 'primary'}
            label={m ? t('jobPage.writeAgain') : t('jobPage.writeTexts')}
            body={() => ({ questions: q })}
            onResult={onDone}
          />
        )}
      </Card>
      {m && (
        <>
          {block(t('jobPage.messageToTheRecruiter'), m.recruiter)}
          {block(t('jobPage.linkedinConnectionNote'), m.connection, 300)}
          {block(t('common.coverLetter'), m.coverLetter)}
          {m.coverLetter && (
            <div>
              <Button
                icon={FileText}
                onClick={async () => {
                  const r = await api<{ id: string }>(`/${pid}/docs`, 'POST', {
                    name: `Carta_${(job.meta.company || job.meta.title).replace(/\s+/g, '_')}`,
                    kind: 'letter',
                    from: `job:${job.id}`,
                  });
                  router.push(`/p/${pid}/cv/${r.id}`);
                }}
              >
                {t('jobPage.editAsALetterWithVersions')}
              </Button>
            </div>
          )}
          {m.answers.map((x, i) => (
            <div key={i}>{block(x.question, x.answer)}</div>
          ))}
          <p className="muted small">{t('jobPage.readThemAndAdjustThemTo')}</p>
        </>
      )}
    </>
  );
}

function Post({ job, base, t, onMeta }: { job: Job; base: string; t: T; onMeta: (m: JobMeta) => void }) {
  const [m, setM] = useState(job.meta);
  const save = useAutosave(m, async (v) => {
    await api(`${base}/meta`, 'PUT', v);
    onMeta(v);
  });
  return (
    <>
      <Card title={t('jobPage.jobDetails')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          <Field label={t('common.role')}>
            <input
              className="input"
              value={m.title}
              onChange={(e) => setM({ ...m, title: e.target.value })}
            />
          </Field>
          <Field label={t('common.company')}>
            <input
              className="input"
              value={m.company}
              onChange={(e) => setM({ ...m, company: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('common.link')}>
          <input className="input" value={m.url} onChange={(e) => setM({ ...m, url: e.target.value })} />
        </Field>
      </Card>
      <Card title={t('jobPage.originalText')}>
        <p className="muted small">{t('jobPage.savedBecauseJobPostsDisappear')}</p>
        <div style={{ whiteSpace: 'pre-wrap', maxHeight: 600, overflow: 'auto' }}>{job.text}</div>
      </Card>
    </>
  );
}

'use client';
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
} from '../../lib/schema.ts';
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
import { SaveState, stageLabel, stageTone, usePerson } from '../shell.tsx';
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
  const { id, t, reloadJobs } = usePerson(),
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
        <Link href={`/p/${id}/jobs`}>← {t('Vacantes', 'Jobs')}</Link>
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
  // Cancelar no borra: queda como historia, con motivo, y se puede reabrir.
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
            ? `${t('Cancelada', 'Cancelled')}${closed.note ? `: ${closed.note}` : ''}`
            : t('Vacante reabierta', 'Job reopened'),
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
      title={t('Cancelar vacante', 'Cancel job')}
      description={t(
        'No se borra: queda en Vacantes como Cancelada, con su historial, y la puede reabrir. Para borrarla use Eliminar.',
        'It is not deleted: it stays in Jobs as Cancelled, with its history, and you can reopen it. To remove it, use Delete.',
      )}
      footer={
        <>
          <Button onClick={() => setCancelling(false)}>{t('Volver', 'Back')}</Button>
          <Button
            variant="primary"
            icon={Archive}
            onClick={() => setClosed({ reason: 'cancelled', at: new Date().toISOString(), note: why.trim() })}
          >
            {t('Cancelar vacante', 'Cancel job')}
          </Button>
        </>
      }
    >
      <Field label={t('Motivo (opcional)', 'Reason (optional)')}>
        <input
          className="input"
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder={t('Ej.: no me interesó el salario', 'E.g.: salary did not fit')}
        />
      </Field>
    </Dialog>
  );
  const remove = async () => {
    if (
      await ask({
        title: t('Eliminar vacante', 'Delete job'),
        body: t(
          `Se moverá "${job.meta.title}" a la papelera de la persona (carpeta trash).`,
          `"${job.meta.title}" will be moved to this person's trash folder.`,
        ),
        ok: t('Eliminar', 'Delete'),
        cancel: t('Cancelar', 'Cancel'),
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
        {t('Vacantes', 'Jobs')}
      </Link>
      <div className="ph">
        <div>
          <div className="row">
            <h1>{job.meta.title || t('Vacante sin título', 'Untitled job')}</h1>
            <Badge tone={stageTone(stage(job.application))}>{stageLabel(stage(job.application), t)}</Badge>
          </div>
          <p>{[job.meta.company, job.analysis?.location].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="row">
          {job.meta.url && (
            <a className="btn secondary" href={job.meta.url} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              {t('Ver vacante', 'View job')}
            </a>
          )}
          {isClosed ? (
            <Button icon={RotateCcw} onClick={() => setClosed(null)}>
              {t('Reabrir', 'Reopen')}
            </Button>
          ) : (
            <Button icon={Archive} onClick={() => setCancelling(true)}>
              {t('Cancelar vacante', 'Cancel job')}
            </Button>
          )}
          <Button variant="danger" icon={Trash2} onClick={remove}>
            {t('Eliminar', 'Delete')}
          </Button>
        </div>
      </div>
      <Tabs
        label={t('Secciones de la vacante', 'Job sections')}
        value={tab}
        onChange={setTab}
        items={[
          ['fit', t('Encaje', 'Fit'), Gauge],
          ['cv', t('CV adaptado', 'Tailored CV'), FileText],
          ['messages', t('Mensajes', 'Messages'), Mail],
          ['track', t('Seguimiento', 'Tracking'), ListChecks],
          ['interview', t('Entrevista', 'Interview'), MessagesSquare],
          ['assistant', t('Asistente', 'Assistant'), Bot],
          ['job', t('Vacante', 'Job post'), ScrollText],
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
            rebuildLabel={t('Empezar de nuevo', 'Start over')}
          />
        </div>
        <div className="row" style={{ position: 'fixed', bottom: 16, left: 260, zIndex: 20 }}>
          <Button
            icon={Library}
            onClick={async () => {
              const r = await api<{ id: string }>(`/${id}/docs`, 'POST', {
                name: `${job.cv!.language === 'en' ? 'CV_EN' : 'CV'}_to_${(job.meta.company || job.meta.title).replace(/\s+/g, '_')}`,
                kind: 'cv',
                from: `job:${jid}`,
              });
              router.push(`/p/${id}/cv/${r.id}`);
            }}
          >
            {t('Guardar en la biblioteca', 'Save to library')}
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
            language={job.analysis?.language ?? 'es'}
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
            intro={t('Asistente de esta vacante', 'Assistant for this job')}
            starters={[
              t(
                '¿Qué tan bien encajo y qué debería resaltar?',
                'How well do I fit and what should I highlight?',
              ),
              t('¿Qué hago ahora con esta postulación?', 'What should I do now with this application?'),
              t(
                '¿Qué me podrían preguntar en la próxima entrevista?',
                'What might they ask in the next interview?',
              ),
              t('Ayúdeme a responder el último correo.', 'Help me reply to the last email.'),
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
}: {
  job: Job;
  base: string;
  t: T;
  onJob: (a: JobResult, i: Issue[]) => void;
  reload: () => void;
  goCv: () => void;
}) {
  const { d } = usePerson(),
    a = job.analysis;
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
      label={a ? t('Analizar de nuevo', 'Analyze again') : t('Analizar vacante', 'Analyze job')}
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
        title={t('¿Encaja con usted?', 'Is it a fit?')}
        action={<div style={{ justifySelf: 'stretch', textAlign: 'left' }}>{task}</div>}
      >
        {t(
          'La IA separa los requisitos y los compara con su perfil, con evidencia.',
          'AI separates the requirements and compares them with your profile, with evidence.',
        )}
      </Empty>
    );
  const label = {
    meets: t('Con evidencia', 'Evidence'),
    partial: t('Parcial', 'Partial'),
    missing: t('No aparece en su perfil', 'Not found in your profile'),
    unknown: t('Por confirmar', 'To confirm'),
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
    apply: t('Recomendación: aplicar', 'Recommendation: apply'),
    referral: t('Recomendación: buscar un referido', 'Recommendation: find a referral'),
    skip: t('Recomendación: no aplicar', 'Recommendation: skip'),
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
        <Callout
          tone="danger"
          title={t(
            'Quizá no pueda aplicar desde su ubicación',
            'You may not be able to apply from your location',
          )}
        >
          {a.remote.regions}
        </Callout>
      )}
      {job.issues.map((i) => (
        <Callout key={i.es} tone="warning" title={t(i.es, i.en)} />
      ))}
      {a.summary && <p>{a.summary}</p>}
      <div className="grid">
        {(
          [
            [
              t('Modalidad', 'Work mode'),
              {
                onsite: t('Presencial', 'On-site'),
                hybrid: t('Híbrido', 'Hybrid'),
                remote: t('Remoto', 'Remote'),
                unknown: t('No se indica', 'Not stated'),
              }[a.remote.mode] + (a.remote.regions ? ` · ${a.remote.regions}` : ''),
            ],
            [t('Nivel', 'Level'), a.seniority || '—'],
            [t('Salario', 'Salary'), a.salary || t('No se indica', 'Not stated')],
            [t('Idioma', 'Language'), a.language === 'es' ? 'Español' : 'English'],
          ] as const
        ).map(([l, v]) => (
          <div className="card stack-sm" style={{ padding: 14, gap: 2 }} key={l}>
            <span className="small muted">{l}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {group('essential', t('Requisitos esenciales', 'Must-have requirements'))}
      {group('nice', t('Deseables', 'Nice to have'))}
      <p className="muted small">
        {t(
          '"No aparece" significa que no está en su perfil, no que usted no lo sepa. Si lo tiene, agréguelo al perfil y analice de nuevo.',
          '"Not found" means it is not in your profile, not that you lack it. If you have it, add it to your profile and analyze again.',
        )}
      </p>
      {!!a.keywords.length && (
        <Card title={t('Palabras clave', 'Keywords')}>
          <p className="muted small">
            {t(
              'Úselas en su CV solo si las respalda su experiencia.',
              'Use them in your CV only if your experience backs them.',
            )}
          </p>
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
        <Card title={t('Preguntas excluyentes probables', 'Likely screening questions')}>
          <p className="muted small">
            {t(
              'Si lo rechazan muy rápido, suele ser por una de estas. Responda siempre la verdad.',
              'Very fast rejections usually come from one of these. Always answer truthfully.',
            )}
          </p>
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
            <h2>{t('Siguiente paso', 'Next step')}</h2>
            <p className="muted">{t('Adapte su CV a esta vacante.', 'Tailor your CV to this job.')}</p>
          </div>
          <Button variant="primary" icon={FileText} onClick={goCv}>
            {t('Ir al CV adaptado', 'Go to tailored CV')}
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
    <Card title={t('Crear CV para esta vacante', 'Create a CV for this job')}>
      <p>
        {t(
          'Se crea una copia aparte; su CV general no cambia. Después la IA propone ajustes y usted acepta uno por uno.',
          'A separate copy is created; your general CV does not change. Then AI suggests edits and you accept them one by one.',
        )}
      </p>
      {!job.analysis && (
        <Callout
          tone="warning"
          title={t(
            'Primero analice la vacante para que la IA sepa qué adaptar.',
            'Analyze the job first so AI knows what to tailor.',
          )}
        />
      )}
      {lib.length > 0 && (
        <Field
          label={t('Partir de', 'Start from')}
          hint={t(
            'Elija la versión de su biblioteca más cercana a este puesto.',
            'Pick the library version closest to this role.',
          )}
        >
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
        label={t('Idioma del CV', 'CV language')}
        hint={
          job.analysis
            ? t(
                `La vacante está en ${job.analysis.language === 'es' ? 'español' : 'inglés'}.`,
                `The job is in ${job.analysis.language === 'es' ? 'Spanish' : 'English'}.`,
              )
            : undefined
        }
      >
        <select
          className="input"
          style={{ maxWidth: 240 }}
          value={lang}
          onChange={(e) => setLang(e.target.value)}
        >
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </Field>
      {translate && (
        <Callout title={t('Se traducirá', 'It will be translated')}>
          {t(
            'Se parte del perfil con títulos y fechas en el nuevo idioma. La IA propone la traducción del resto y usted la revisa.',
            'It starts from your profile with headings and dates in the new language. AI proposes the translation of the rest and you review it.',
          )}
        </Callout>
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
          {t('Crear CV adaptado', 'Create tailored CV')}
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
        action={<CopyButton text={text} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />}
      >
        <p style={{ whiteSpace: 'pre-line' }}>{text}</p>
        <p
          className={`small ${limit && text.length > limit ? '' : 'muted'}`}
          style={limit && text.length > limit ? { color: 'var(--danger)' } : undefined}
        >
          {text.length}
          {limit ? ` / ${limit}` : ''} {t('caracteres', 'characters')}
        </p>
      </Card>
    );
  return (
    <>
      <Card title={t('Textos para postular', 'Application texts')}>
        <p className="muted">
          {t(
            'Mensaje para el reclutador, nota de conexión, carta y respuestas del formulario, con hechos de su perfil.',
            'Recruiter message, connection note, cover letter and form answers, using facts from your profile.',
          )}
        </p>
        <Field
          label={t('Preguntas del formulario (opcional)', 'Application form questions (optional)')}
          hint={t(
            'Pegue las preguntas abiertas del formulario, una por línea.',
            'Paste the open questions from the form, one per line.',
          )}
        >
          <textarea className="input" rows={3} value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        {!job.analysis ? (
          <Callout tone="warning" title={t('Primero analice la vacante.', 'Analyze the job first.')} />
        ) : (
          <AiTask<MessagesResult>
            path={base}
            task="messages"
            t={t}
            refine={!!m}
            icon={Mail}
            variant={m ? 'secondary' : 'primary'}
            label={m ? t('Redactar de nuevo', 'Write again') : t('Redactar textos', 'Write texts')}
            body={() => ({ questions: q })}
            onResult={onDone}
          />
        )}
      </Card>
      {m && (
        <>
          {block(t('Mensaje al reclutador', 'Message to the recruiter'), m.recruiter)}
          {block(t('Nota de conexión en LinkedIn', 'LinkedIn connection note'), m.connection, 300)}
          {block(t('Carta de presentación', 'Cover letter'), m.coverLetter)}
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
                {t('Editar como carta (con versiones y PDF)', 'Edit as a letter (with versions and PDF)')}
              </Button>
            </div>
          )}
          {m.answers.map((x, i) => (
            <div key={i}>{block(x.question, x.answer)}</div>
          ))}
          <p className="muted small">
            {t(
              'Léalos y ajústelos a su voz antes de enviarlos.',
              'Read them and adjust them to your voice before sending.',
            )}
          </p>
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
      <Card title={t('Datos de la vacante', 'Job details')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          <Field label={t('Puesto', 'Role')}>
            <input
              className="input"
              value={m.title}
              onChange={(e) => setM({ ...m, title: e.target.value })}
            />
          </Field>
          <Field label={t('Empresa', 'Company')}>
            <input
              className="input"
              value={m.company}
              onChange={(e) => setM({ ...m, company: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('Enlace', 'Link')}>
          <input className="input" value={m.url} onChange={(e) => setM({ ...m, url: e.target.value })} />
        </Field>
      </Card>
      <Card title={t('Texto original', 'Original text')}>
        <p className="muted small">
          {t('Se guarda porque las vacantes desaparecen.', 'Saved because job posts disappear.')}
        </p>
        <div style={{ whiteSpace: 'pre-wrap', maxHeight: 600, overflow: 'auto' }}>{job.text}</div>
      </Card>
    </>
  );
}

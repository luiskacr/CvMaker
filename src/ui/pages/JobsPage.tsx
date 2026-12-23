'use client';
import { Briefcase, Columns3, Download, ExternalLink, List, MessagesSquare, Plus } from 'lucide-react';
import { Chat } from '../Chat.tsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Stage } from '../../lib/schema.ts';
import { reasonLabel } from './Track.tsx';
import { api } from '../api.ts';
import { Badge, Button, Callout, Dialog, Empty, Field, PageHeader, Segmented, Skeleton } from '../kit.tsx';
import {
  companySlug,
  daysSince,
  fmtDate,
  stageLabel,
  stageTone,
  today,
  usePerson,
  type JobRow,
} from '../shell.tsx';

export const decisionBadge = (v: JobRow['decision'], t: (es: string, en: string) => string) =>
  v === 'apply' ? (
    <Badge tone="success">{t('Aplicar', 'Apply')}</Badge>
  ) : v === 'referral' ? (
    <Badge tone="info">{t('Buscar referido', 'Find a referral')}</Badge>
  ) : v === 'skip' ? (
    <Badge tone="danger">{t('No aplicar', 'Skip')}</Badge>
  ) : (
    <Badge>{t('Sin analizar', 'Not analyzed')}</Badge>
  );
export const statusParts = (c: JobRow['count'], t: (es: string, en: string) => string) => [
  { key: 'meets', label: t('Con evidencia', 'Evidence'), value: c.meets, color: 'var(--viz-good)' },
  { key: 'partial', label: t('Parcial', 'Partial'), value: c.partial, color: 'var(--viz-warn)' },
  { key: 'missing', label: t('No aparece', 'Not found'), value: c.missing, color: 'var(--viz-bad)' },
  { key: 'unknown', label: t('Por confirmar', 'To confirm'), value: c.unknown, color: 'var(--viz-none)' },
];

export function JobsPage() {
  const { id, t, lang, jobs, reloadJobs, companies } = usePerson(),
    router = useRouter();
  const [view, setView] = useState<'list' | 'board' | 'assistant'>('list');
  useEffect(() => {
    const v = localStorage.getItem('cvmaker.jobs');
    if (v === 'board' || v === 'list' || v === 'assistant') setView(v);
  }, []);
  const [open, setOpen] = useState(false),
    [f, setF] = useState({ url: '', text: '', title: '', company: '' }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const wait = companies[companySlug(f.company)];
  const [fetching, setFetching] = useState(false),
    [fetched, setFetched] = useState('');
  const fetchLink = async () => {
    setFetching(true);
    setError('');
    setFetched('');
    try {
      const r = await api<{ title: string; company: string; location: string; text: string; source: string }>(
        `/${id}/fetch-job`,
        'POST',
        { url: f.url },
      );
      setF({
        ...f,
        title: f.title || r.title,
        company: f.company || r.company,
        text: [r.location && `Ubicación: ${r.location}`, r.text].filter(Boolean).join('\n\n'),
      });
      setFetched(r.source);
    } catch (e) {
      setError((e as Error).message);
    }
    setFetching(false);
  };
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api<{ id: string }>(`/${id}/jobs`, 'POST', f);
      reloadJobs();
      router.push(`/p/${id}/jobs/${r.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setOpen(true)}>
      {t('Agregar vacante', 'Add job')}
    </Button>
  );
  return (
    <div className="page">
      <PageHeader
        title={t('Vacantes', 'Jobs')}
        description={t(
          'Vea si encaja, adapte su CV y lleve el seguimiento de cada postulación.',
          'See if you fit, tailor your CV and track each application.',
        )}
      >
        {!!jobs?.length && (
          <>
            <Segmented
              label={t('Vista', 'View')}
              value={view}
              onChange={(v) => {
                setView(v);
                localStorage.setItem('cvmaker.jobs', v);
              }}
              items={[
                ['list', t('Lista', 'List'), List],
                ['board', t('Tablero', 'Board'), Columns3],
                ['assistant', t('Asistente', 'Assistant'), MessagesSquare],
              ]}
            />
            {add}
          </>
        )}
      </PageHeader>
      {!!jobs?.length && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
          {(['saved', 'applied', 'in_process', 'offer', 'closed'] as Stage[]).map((s) => (
            <div className="card stat" style={{ padding: 16 }} key={s}>
              <span className="v">{jobs.filter((j) => j.stage === s).length}</span>
              <span className="l">{stageLabel(s, t)}</span>
            </div>
          ))}
        </div>
      )}
      {jobs === null ? (
        <Skeleton h={180} />
      ) : !jobs.length ? (
        <Empty icon={Briefcase} title={t('Agregue la primera vacante', 'Add your first job')} action={add}>
          {t(
            'Copie el texto de una vacante de LinkedIn o de la página de la empresa.',
            'Copy a job description from LinkedIn or the company site.',
          )}
        </Empty>
      ) : view === 'assistant' ? (
        <Chat
          person={id}
          scope="jobs"
          t={t}
          intro={t('Asistente de sus vacantes y postulaciones', 'Assistant for your jobs and applications')}
          starters={[
            t(
              '¿A cuáles postulaciones debería dar seguimiento esta semana?',
              'Which applications should I follow up on this week?',
            ),
            t(
              '¿Cuál de mis vacantes encaja mejor con mi perfil y por qué?',
              'Which of my jobs fits my profile best and why?',
            ),
            t(
              '¿Ves algún patrón en mis rechazos o en dónde se detienen mis procesos?',
              'Do you see a pattern in my rejections or where my processes stall?',
            ),
            t('¿Qué debería priorizar hoy?', 'What should I prioritize today?'),
          ]}
        />
      ) : view === 'board' ? (
        <Board jobs={jobs} id={id} t={t} lang={lang} />
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'auto' }}>
          <table className="t">
            <thead>
              <tr>
                <th>{t('Puesto', 'Role')}</th>
                <th>{t('Etapa', 'Stage')}</th>
                <th>{t('Recomendación', 'Recommendation')}</th>
                <th style={{ width: 240 }}>{t('Requisitos esenciales', 'Must-have requirements')}</th>
                <th>{t('Próximo paso', 'Next step')}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => {
                const total = j.count.meets + j.count.partial + j.count.missing + j.count.unknown;
                return (
                  <tr key={j.id} className="link" onClick={() => router.push(`/p/${id}/jobs/${j.id}`)}>
                    <td>
                      <a
                        href={`/p/${id}/jobs/${j.id}`}
                        onClick={(e) => e.preventDefault()}
                        style={{ color: 'inherit', textDecoration: 'none', fontWeight: 500 }}
                      >
                        {j.title || t('Sin título', 'Untitled')}
                      </a>
                      <div className="muted small">{j.company}</div>
                    </td>
                    <td>
                      <Badge tone={stageTone(j.stage)}>{stageLabel(j.stage, t)}</Badge>
                      {j.step && j.stage !== 'closed' && <div className="small muted">{j.step}</div>}
                    </td>
                    <td>{decisionBadge(j.decision, t)}</td>
                    <td>
                      {total ? (
                        <div className="stack-sm" style={{ gap: 4 }}>
                          <div
                            className="split"
                            role="img"
                            aria-label={statusParts(j.count, t)
                              .map((p) => `${p.label} ${p.value}`)
                              .join(', ')}
                          >
                            {statusParts(j.count, t)
                              .filter((p) => p.value)
                              .map((p) => (
                                <span key={p.key} style={{ flex: p.value, background: p.color }} />
                              ))}
                          </div>
                          <span className="small muted">
                            {j.count.meets} {t('de', 'of')} {total} {t('con evidencia', 'with evidence')}
                          </span>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="small">
                      {j.next.date ? (
                        <span style={j.next.date < today() ? { color: 'var(--danger)' } : undefined}>
                          {fmtDate(j.next.date, lang)}
                          {j.next.text && <span className="muted"> · {j.next.text}</span>}
                        </span>
                      ) : (
                        <span className="muted">{fmtDate(j.created, lang)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('Agregar vacante', 'Add job')}
        description={t(
          'Pegue el enlace y toque Traer, o copie el texto de la vacante. LinkedIn, Indeed y Glassdoor: copie el texto.',
          'Paste the link and tap Fetch, or copy the job text. LinkedIn, Indeed and Glassdoor: copy the text.',
        )}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>{t('Cancelar', 'Cancel')}</Button>
            <Button variant="primary" loading={busy} disabled={f.text.trim().length < 80} onClick={create}>
              {t('Guardar vacante', 'Save job')}
            </Button>
          </>
        }
      >
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'end' }}>
          <div className="grow">
            <Field label={t('Enlace (opcional)', 'Link (optional)')}>
              <input
                className="input"
                type="url"
                value={f.url}
                placeholder="https://"
                onChange={(e) => setF({ ...f, url: e.target.value })}
              />
            </Field>
          </div>
          {/^https?:\/\//.test(f.url) && (
            <>
              <Button icon={Download} loading={fetching} onClick={fetchLink}>
                {t('Traer desde el enlace', 'Fetch from link')}
              </Button>
              <a
                className="btn secondary icon"
                href={f.url}
                target="_blank"
                rel="noreferrer"
                aria-label={t('Abrir enlace', 'Open link')}
              >
                <ExternalLink aria-hidden />
              </a>
            </>
          )}
        </div>
        {fetched && (
          <Callout
            tone="success"
            title={t(
              `Leída de ${fetched}. Revise el texto antes de guardar.`,
              `Read from ${fetched}. Review the text before saving.`,
            )}
          />
        )}
        <Field
          label={t('Texto de la vacante', 'Job description')}
          hint={t(
            'Incluya requisitos, responsabilidades y ubicación.',
            'Include requirements, responsibilities and location.',
          )}
        >
          <textarea
            className="input"
            rows={8}
            style={{ maxHeight: 320 }}
            value={f.text}
            onChange={(e) => setF({ ...f, text: e.target.value })}
          />
        </Field>
        {wait?.waitUntil && wait.waitUntil > today() && (
          <Callout
            tone="warning"
            title={t(
              `En espera para ${wait.name} hasta ${fmtDate(wait.waitUntil, lang)}`,
              `Waiting for ${wait.name} until ${fmtDate(wait.waitUntil, lang)}`,
            )}
          >
            {t('Puede guardarla igual.', 'You can save it anyway.')}
          </Callout>
        )}
        <div className="grid">
          <Field label={t('Puesto (opcional)', 'Role (optional)')}>
            <input
              className="input"
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
            />
          </Field>
          <Field label={t('Empresa (opcional)', 'Company (optional)')}>
            <input
              className="input"
              value={f.company}
              onChange={(e) => setF({ ...f, company: e.target.value })}
            />
          </Field>
        </div>
        {error && <Callout tone="danger" title={error} />}
      </Dialog>
    </div>
  );
}

function Board({
  jobs,
  id,
  t,
  lang,
}: {
  jobs: JobRow[];
  id: string;
  t: (es: string, en: string) => string;
  lang: string;
}) {
  return (
    <div className="board">
      {(['saved', 'applied', 'in_process', 'offer', 'closed'] as Stage[]).map((s) => {
        const list = jobs.filter((j) => j.stage === s);
        return (
          <section className="col" key={s} aria-label={stageLabel(s, t)}>
            <header>
              <Badge tone={stageTone(s)}>{stageLabel(s, t)}</Badge>
              <span className="small muted">{list.length}</span>
            </header>
            {list.map((j) => (
              <Link key={j.id} href={`/p/${id}/jobs/${j.id}`} className="jcard">
                <b>{j.title || t('Sin título', 'Untitled')}</b>
                <span className="small muted">{j.company}</span>
                {s !== 'saved' && s !== 'closed' && j.step && <span className="small">{j.step}</span>}
                {s === 'closed' && j.closed && (
                  <span className="small muted">{reasonLabel(j.closed, t)}</span>
                )}
                <div className="row" style={{ gap: 6 }}>
                  {j.next.date && (
                    <Badge tone={j.next.date < today() ? 'danger' : 'warning'}>
                      {fmtDate(j.next.date, lang)}
                    </Badge>
                  )}
                  {s !== 'closed' && (
                    <span className="small muted">
                      {daysSince(j.lastAt)} {t('días sin cambios', 'days unchanged')}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}

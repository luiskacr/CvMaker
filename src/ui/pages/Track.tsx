'use client';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleDot,
  ListPlus,
  Clock,
  Inbox,
  Mail,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { hoursBetween, mergeSteps, PIPELINES, QUICK_STEPS, stepsFrom, uid } from '../../lib/pipeline.ts';
import {
  Application,
  CLOSE_REASONS,
  type Draft,
  type EmailRead,
  type JobMeta,
  type ProcessResult,
} from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  CopyButton,
  Dialog,
  Field,
  Fold,
  IconButton,
  Segmented,
  useAutosave,
  useToast,
} from '../kit.tsx';
import { companySlug, fmtDate, SaveState, today, usePerson, ymd } from '../shell.tsx';

const now = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const ICON: Record<Application['events'][number]['type'], LucideIcon> = {
  saved: CircleDot,
  applied: Send,
  step: Check,
  note: StickyNote,
  email_in: Inbox,
  email_out: Mail,
  interview: Users,
  closed: XCircle,
  reopened: RotateCcw,
};
export const reasonLabel = (r: string, t: T) =>
  ({
    rejected: t('Rechazada', 'Rejected'),
    no_response: t('Sin respuesta', 'No response'),
    withdrawn: t('Me retiré', 'Withdrew'),
    closed: t('Vacante cerrada', 'Job closed'),
    accepted: t('Oferta aceptada', 'Offer accepted'),
    declined: t('Oferta rechazada por mí', 'Offer declined'),
    cancelled: t('Cancelada', 'Cancelled'),
  })[r] ?? r;

export function Track({
  base,
  meta,
  exports,
  initial,
  t,
  onChange,
}: {
  base: string;
  meta: JobMeta;
  exports: string[];
  initial: Application | null;
  t: T;
  onChange: () => void;
}) {
  const jobId = base.split('/').pop();
  const [told, setTold] = useState(''),
    [proc, setProc] = useState<ProcessResult | null>(null);
  // Abierto al inicio si el proceso aún no se conoce; después lo decide la persona.
  const [procOpen, setProcOpen] = useState(
    () => !!initial?.appliedAt && initial.steps.length <= 2 && !initial.closed,
  );
  const { id, lang, companies, reloadCompanies } = usePerson(),
    toast = useToast();
  const [a, setA] = useState<Application>(initial ?? Application.parse({}));
  const save = useAutosave(
    a,
    async (v) => {
      await api(`${base}/application`, 'PUT', v);
      onChange();
    },
    !!a.appliedAt || !!initial,
  );
  const [form, setForm] = useState({
    appliedAt: now(),
    channel: '',
    cvFile: exports.at(-1) ?? '',
    tpl: 'general',
  });
  const [closing, setClosing] = useState(false),
    [close, setClose] = useState({
      reason: 'rejected',
      at: now(),
      note: '',
      wait: '',
      source: 'company' as 'company' | 'self',
    });
  const [note, setNote] = useState({
    type: 'note' as 'note' | 'interview' | 'email_in' | 'email_out',
    text: '',
    at: now(),
  });
  const [mail, setMail] = useState<'in' | 'out'>('in'),
    [email, setEmail] = useState(''),
    [read, setRead] = useState<EmailRead | null>(null);
  const [purpose, setPurpose] = useState('followup'),
    [notes, setNotes] = useState(''),
    [draft, setDraft] = useState<Draft | null>(null);
  const log = (
    v: Application,
    type: Application['events'][number]['type'],
    text: string,
    at = new Date().toISOString(),
  ) => ({ ...v, events: [...v.events, { id: uid(), at, type, text }] });
  const channels = [
    t('Portal de la empresa', 'Company portal'),
    'LinkedIn',
    t('Referido', 'Referral'),
    t('Correo', 'Email'),
    t('Reclutador', 'Recruiter'),
    t('Feria de empleo', 'Job fair'),
    t('Otro', 'Other'),
  ];
  const slug = companySlug(meta.company),
    company = slug ? companies[slug] : undefined;

  if (a.closed && !a.appliedAt)
    return (
      <Card title={`${t('Cancelada', 'Cancelled')}${a.closed.note ? ` · ${a.closed.note}` : ''}`}>
        <p className="muted">
          {t(
            'No la envió. Queda en el historial y se puede reabrir.',
            'You did not send it. It stays in your history and can be reopened.',
          )}
        </p>
        <div>
          <Button
            icon={RotateCcw}
            onClick={() =>
              setA(log({ ...a, closed: null }, 'reopened', t('Vacante reabierta', 'Job reopened')))
            }
          >
            {t('Reabrir', 'Reopen')}
          </Button>
        </div>
      </Card>
    );
  if (!a.appliedAt)
    return (
      <Card title={t('Registrar postulación', 'Log your application')}>
        <p className="muted">
          {t(
            'Guardar una vacante no es postular. Regístrela cuando la envíe, para llevar el seguimiento.',
            'Saving a job is not applying. Log it when you send it, to track it.',
          )}
        </p>
        {company?.waitUntil && company.waitUntil > today() && (
          <Callout
            tone="warning"
            title={t(
              `En espera para ${company.name} hasta ${fmtDate(company.waitUntil, lang)}`,
              `Waiting for ${company.name} until ${fmtDate(company.waitUntil, lang)}`,
            )}
          >
            {company.source === 'company'
              ? t('Lo indicó la empresa.', 'The company said so.')
              : t('Lo decidió usted.', 'You decided this.')}{' '}
            {company.note}
          </Callout>
        )}
        <div className="grid">
          <Field label={t('Fecha y hora de envío', 'Date and time sent')}>
            <input
              className="input"
              type="datetime-local"
              value={form.appliedAt}
              onChange={(e) => setForm({ ...form, appliedAt: e.target.value })}
            />
          </Field>
          <Field label={t('Canal', 'Channel')}>
            <select
              className="input"
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value })}
            >
              <option value="">—</option>
              {channels.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid">
          <Field
            label={t('CV enviado', 'CV sent')}
            hint={
              exports.length
                ? undefined
                : t(
                    'Descargue su CV adaptado para guardar cuál envió.',
                    'Download your tailored CV to record which one you sent.',
                  )
            }
          >
            <select
              className="input"
              value={form.cvFile}
              onChange={(e) => setForm({ ...form, cvFile: e.target.value })}
            >
              <option value="">{t('Otro / no lo sé', 'Other / not sure')}</option>
              {exports.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('Pasos del proceso', 'Process steps')}
            hint={t('Podrá cambiarlos después.', 'You can change them later.')}
          >
            <select
              className="input"
              value={form.tpl}
              onChange={(e) => setForm({ ...form, tpl: e.target.value })}
            >
              {PIPELINES.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(p.es, p.en)}: {p.steps.map((s) => s[lang === 'es' ? 0 : 1]).join(' → ')}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div>
          <Button
            variant="primary"
            icon={Send}
            onClick={() => {
              const steps = stepsFrom(form.tpl, lang);
              steps[0].doneAt = form.appliedAt;
              setProcOpen(form.tpl === 'unknown');
              setA(
                log(
                  {
                    ...a,
                    appliedAt: form.appliedAt,
                    channel: form.channel,
                    cvFile: form.cvFile,
                    steps,
                    current: 0,
                  },
                  'applied',
                  `${t('Postulación enviada', 'Application sent')}${form.channel ? ` · ${form.channel}` : ''}`,
                  form.appliedAt,
                ),
              );
              toast(t('Postulación registrada', 'Application logged'));
            }}
          >
            {t('Registrar postulación', 'Log application')}
          </Button>
        </div>
      </Card>
    );

  const cur = a.steps[a.current],
    next = a.steps[a.current + 1];
  const advance = () => {
    if (!next) return;
    const steps = a.steps.map((s, i) => (i === a.current + 1 ? { ...s, doneAt: now() } : s));
    setA(
      log(
        { ...a, steps, current: a.current + 1, next: { text: '', date: '' } },
        'step',
        `${t('Pasó a', 'Moved to')} ${next.name}`,
      ),
    );
  };
  const editStep = (i: number, v: Partial<Application['steps'][number]>) =>
    setA({ ...a, steps: a.steps.map((s, j) => (j === i ? { ...s, ...v } : s)) });
  // Inserta antes de la oferta (si la hay) y nunca antes del paso actual.
  const addStep = (name: string) => {
    const last = a.steps.at(-1),
      at = Math.max(a.current + 1, last?.category === 'offer' ? a.steps.length - 1 : a.steps.length);
    setA({
      ...a,
      steps: [
        ...a.steps.slice(0, at),
        { id: uid(), name, category: 'in_process', doneAt: '' },
        ...a.steps.slice(at),
      ],
    });
  };
  const moveStep = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= a.steps.length) return;
    const steps = [...a.steps];
    [steps[i], steps[j]] = [steps[j], steps[i]];
    setA({ ...a, steps, current: a.current === i ? j : a.current === j ? i : a.current });
  };
  const hours = a.closed?.reason === 'rejected' ? hoursBetween(a.appliedAt, a.closed.at) : NaN;
  const overdue = a.next.date && a.next.date < today();
  const doClose = async () => {
    setA(
      log(
        {
          ...a,
          closed: { reason: close.reason as (typeof CLOSE_REASONS)[number], at: close.at, note: close.note },
          next: { text: '', date: '' },
        },
        'closed',
        `${reasonLabel(close.reason, t)}${close.note ? `: ${close.note}` : ''}`,
        new Date(close.at).toISOString(),
      ),
    );
    if (close.wait && slug) {
      await api(`/${id}/companies/${slug}`, 'PUT', {
        name: meta.company,
        waitUntil: close.wait,
        source: close.source,
        note: `${meta.title} · ${close.note}`.trim(),
      });
      reloadCompanies();
    }
    setClosing(false);
  };

  return (
    <>
      <Card
        title={
          a.closed
            ? `${t('Cerrada', 'Closed')} · ${reasonLabel(a.closed.reason, t)}`
            : `${t('Etapa actual', 'Current step')}: ${cur?.name ?? '—'}`
        }
        action={<SaveState {...save} t={t} />}
      >
        <ol className="stepper" aria-label={t('Pasos del proceso', 'Process steps')}>
          {a.steps.map((s, i) => (
            <li
              key={s.id}
              className={
                i < a.current || (i === a.current && a.closed) ? 'done' : i === a.current ? 'now' : ''
              }
              aria-current={i === a.current ? 'step' : undefined}
            >
              <span className="dot" aria-hidden>
                {i < a.current ? <Check /> : i + 1}
              </span>
              <span className="small">{s.name}</span>
              {s.doneAt && <span className="small muted">{fmtDate(s.doneAt, lang)}</span>}
            </li>
          ))}
        </ol>
        {!a.closed ? (
          <div className="row">
            {next && (
              <Button variant="primary" icon={Check} onClick={advance}>
                {t('Pasar a', 'Move to')} {next.name}
              </Button>
            )}
            <Button
              icon={XCircle}
              onClick={() => {
                setClose({ ...close, at: now() });
                setClosing(true);
              }}
            >
              {t('Cerrar proceso', 'Close process')}
            </Button>
          </div>
        ) : (
          <div className="row">
            <Button
              icon={RotateCcw}
              onClick={() =>
                setA(log({ ...a, closed: null }, 'reopened', t('Proceso reabierto', 'Process reopened')))
              }
            >
              {t('Reabrir', 'Reopen')}
            </Button>
          </div>
        )}
        {Number.isFinite(hours) && hours >= 0 && hours < 24 && (
          <Callout
            tone="info"
            title={t(
              `Respuesta ${hours < 1 ? 'en menos de una hora' : `en ${Math.round(hours)} horas`}`,
              `Answer ${hours < 1 ? 'in under an hour' : `in ${Math.round(hours)} hours`}`,
            )}
          >
            {t(
              'Una respuesta tan rápida suele venir de un filtro automático o de las preguntas del formulario (permiso, ubicación, salario, años). Revise esas respuestas primero. Es una pista, no un diagnóstico: también se programan rechazos y hay personas que descartan rápido.',
              'Such a fast answer often comes from an automatic filter or the form questions (work permit, location, salary, years). Check those first. It is a hint, not a diagnosis: rejections can also be scheduled and people can screen quickly.',
            )}
          </Callout>
        )}
        {!a.closed && (
          <div className="grid">
            <Field label={t('Próximo paso', 'Next step')}>
              <input
                className="input"
                value={a.next.text}
                placeholder={t('Ej.: Esperar respuesta de la prueba', 'E.g.: Wait for test result')}
                onChange={(e) => setA({ ...a, next: { ...a.next, text: e.target.value } })}
              />
            </Field>
            <Field label={t('Fecha', 'Date')} error={overdue ? t('Vencido', 'Overdue') : undefined}>
              <input
                className="input"
                type="date"
                value={a.next.date}
                onChange={(e) => setA({ ...a, next: { ...a.next, date: e.target.value } })}
              />
            </Field>
          </div>
        )}
        <Fold
          open={procOpen}
          summary={
            <span className="grow">
              {t('Editar el proceso', 'Edit the process')}
              <span className="muted small">
                {' '}
                · {t('cuando le digan cómo sigue', 'when they tell you what comes next')}
              </span>
            </span>
          }
        >
          <div className="stack-sm">
            <span className="small muted">
              {t('Agregar un paso antes de la oferta:', 'Add a step before the offer:')}
            </span>
            <div className="chips">
              {QUICK_STEPS.map(([es, en]) => (
                <button
                  key={es}
                  type="button"
                  className="btn secondary sm"
                  onClick={() => addStep(t(es, en))}
                >
                  <Plus aria-hidden />
                  {t(es, en)}
                </button>
              ))}
            </div>
          </div>
          <div className="card flat stack-sm" style={{ padding: 14 }}>
            <Field
              label={t('¿Qué le dijeron del proceso?', 'What did they tell you about the process?')}
              hint={t(
                'Pegue el correo o escriba lo que le explicaron. La IA arma los pasos y respeta los que ya pasó.',
                'Paste the email or write what they explained. AI builds the steps and keeps the ones you already passed.',
              )}
            >
              <textarea className="input" rows={2} value={told} onChange={(e) => setTold(e.target.value)} />
            </Field>
            <AiTask<ProcessResult>
              path={`/${id}/jobs/${jobId}`}
              task="process"
              t={t}
              variant="secondary"
              icon={ListPlus}
              label={t('Armar los pasos', 'Build the steps')}
              refine={!!proc}
              body={() => ({ told })}
              onResult={setProc}
            />
            {proc && (
              <div className="stack-sm">
                <span className="small muted">{t('Propuesta', 'Suggested')}:</span>
                <ol style={{ paddingLeft: 18 }}>
                  {mergeSteps(a.steps, a.current, proc.steps).map((s, i) => (
                    <li key={s.id} className={i <= a.current ? 'muted' : ''}>
                      {s.name}
                    </li>
                  ))}
                </ol>
                {proc.note && <Callout title={proc.note} />}
                <div className="row">
                  <Button
                    variant="primary"
                    icon={Check}
                    onClick={() => {
                      setA(
                        log(
                          { ...a, steps: mergeSteps(a.steps, a.current, proc.steps) },
                          'note',
                          t('Proceso actualizado', 'Process updated'),
                        ),
                      );
                      setProc(null);
                      setTold('');
                    }}
                  >
                    {t('Usar estos pasos', 'Use these steps')}
                  </Button>
                  <Button variant="ghost" onClick={() => setProc(null)}>
                    {t('Descartar', 'Discard')}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {a.steps.map((s, i) => (
            <div className="row" key={s.id} style={{ flexWrap: 'nowrap' }}>
              <input
                className="input grow"
                aria-label={`${t('Paso', 'Step')} ${i + 1}`}
                value={s.name}
                onChange={(e) => editStep(i, { name: e.target.value })}
              />
              <select
                className="input"
                style={{ width: 150 }}
                aria-label={t('Tipo de paso', 'Step type')}
                value={s.category}
                onChange={(e) => editStep(i, { category: e.target.value as typeof s.category })}
              >
                <option value="applied">{t('Envío', 'Sent')}</option>
                <option value="in_process">{t('En proceso', 'In process')}</option>
                <option value="offer">{t('Oferta', 'Offer')}</option>
              </select>
              <IconButton
                size="sm"
                icon={ArrowUp}
                label={t('Subir', 'Move up')}
                onClick={() => moveStep(i, -1)}
              />
              <IconButton
                size="sm"
                icon={ArrowDown}
                label={t('Bajar', 'Move down')}
                onClick={() => moveStep(i, 1)}
              />
              <IconButton
                size="sm"
                icon={Trash2}
                variant="danger"
                label={t('Quitar paso', 'Remove step')}
                disabled={a.steps.length < 2}
                onClick={() =>
                  setA({
                    ...a,
                    steps: a.steps.filter((_, j) => j !== i),
                    current: Math.min(a.current > i ? a.current - 1 : a.current, a.steps.length - 2),
                  })
                }
              />
            </div>
          ))}
          <div>
            <Button
              size="sm"
              variant="ghost"
              icon={Plus}
              onClick={() => addStep(t('Nuevo paso', 'New step'))}
            >
              {t('Agregar paso en blanco', 'Add blank step')}
            </Button>
          </div>
        </Fold>
        <p className="muted small">
          {t('Enviada', 'Sent')} {fmtDate(a.appliedAt, lang)}
          {a.channel && ` · ${a.channel}`}
          {a.cvFile && ` · CV: ${a.cvFile}`}
        </p>
      </Card>

      <Card title={t('Correos', 'Emails')}>
        <Segmented
          label={t('Tipo de correo', 'Email type')}
          value={mail}
          onChange={setMail}
          items={[
            ['in', t('Recibí un correo', 'I got an email'), Inbox],
            ['out', t('Escribir un correo', 'Write an email'), Mail],
          ]}
        />
        {mail === 'in' ? (
          <>
            <Field
              label={t('Correo recibido', 'Email received')}
              hint={t(
                'Pegue el correo completo. La IA separa lo que dice de lo que no se puede saber.',
                'Paste the full email. AI separates what it says from what cannot be known.',
              )}
            >
              <textarea className="input" rows={4} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <AiTask<EmailRead>
              path={base}
              task="email"
              t={t}
              icon={MessageSquare}
              variant="secondary"
              label={t('Leer correo', 'Read email')}
              body={() => ({ email })}
              onResult={(r) => {
                setRead(r);
                setA(log(a, 'email_in', r.says));
              }}
            />
            {read && (
              <div className="stack-sm">
                <div className="row">
                  <Badge
                    tone={
                      read.kind === 'rejection'
                        ? 'danger'
                        : read.kind === 'offer' || read.kind === 'interview'
                          ? 'success'
                          : 'info'
                    }
                  >
                    {
                      {
                        rejection: t('Rechazo', 'Rejection'),
                        interview: t('Entrevista', 'Interview'),
                        assessment: t('Prueba', 'Assessment'),
                        request: t('Solicitud', 'Request'),
                        offer: t('Oferta', 'Offer'),
                        acknowledgement: t('Acuse de recibo', 'Acknowledgement'),
                        other: t('Otro', 'Other'),
                      }[read.kind]
                    }
                  </Badge>
                  <b>{read.says}</b>
                </div>
                {!!read.mayMean.length && (
                  <div>
                    <span className="small muted">{t('Podría significar', 'It might mean')}</span>
                    <ul style={{ paddingLeft: 18 }}>
                      {read.mayMean.map((m, i) => (
                        <li key={i}>
                          {m.text}{' '}
                          <Badge>
                            {
                              {
                                low: t('confianza baja', 'low confidence'),
                                medium: t('confianza media', 'medium confidence'),
                                high: t('confianza alta', 'high confidence'),
                              }[m.confidence]
                            }
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {!!read.cannotKnow.length && (
                  <div>
                    <span className="small muted">{t('No se puede saber', 'Cannot be known')}</span>
                    <ul style={{ paddingLeft: 18 }}>
                      {read.cannotKnow.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="row">
                  {read.suggestion.action === 'advance' && next && !a.closed && (
                    <Button variant="primary" icon={Check} onClick={advance}>
                      {t('Pasar a', 'Move to')} {next.name}
                    </Button>
                  )}
                  {read.suggestion.action === 'close' && !a.closed && (
                    <Button
                      variant="primary"
                      icon={XCircle}
                      onClick={() => {
                        setClose({
                          ...close,
                          reason: read.suggestion.reason || 'rejected',
                          at: now(),
                          note: read.says,
                          wait: '',
                        });
                        setClosing(true);
                      }}
                    >
                      {t('Cerrar como', 'Close as')}{' '}
                      {reasonLabel(read.suggestion.reason || 'rejected', t).toLowerCase()}
                    </Button>
                  )}
                </div>
                {read.waitMentioned && (
                  <Callout
                    tone="info"
                    title={t(
                      'El correo menciona cuándo volver a aplicar',
                      'The email mentions when to reapply',
                    )}
                  >
                    {read.waitMentioned}
                  </Callout>
                )}
                {read.reply.body && (
                  <div className="card stack-sm" style={{ padding: 14 }}>
                    <div className="row between">
                      <b>{t('Respuesta sugerida', 'Suggested reply')}</b>
                      <CopyButton
                        text={`${read.reply.subject}\n\n${read.reply.body}`}
                        label={t('Copiar', 'Copy')}
                        done={t('Copiado', 'Copied')}
                      />
                    </div>
                    {read.reply.subject && <p className="small muted">{read.reply.subject}</p>}
                    <p style={{ whiteSpace: 'pre-line' }}>{read.reply.body}</p>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="grid">
              <Field label={t('Para qué', 'Purpose')}>
                <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  <option value="followup">{t('Preguntar por el estado', 'Ask about status')}</option>
                  <option value="thanks">{t('Agradecer la entrevista', 'Thank for the interview')}</option>
                  <option value="feedback">{t('Pedir retroalimentación', 'Ask for feedback')}</option>
                  <option value="other">{t('Otro', 'Other')}</option>
                </select>
              </Field>
              <Field label={t('Notas (opcional)', 'Notes (optional)')}>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t(
                    'Ej.: hablamos de la migración a AWS',
                    'E.g.: we talked about the AWS migration',
                  )}
                />
              </Field>
            </div>
            <AiTask<Draft>
              path={base}
              task="draft"
              t={t}
              icon={Mail}
              variant="secondary"
              label={t('Redactar correo', 'Write email')}
              body={() => ({ purpose, notes })}
              onResult={setDraft}
            />
            {draft && (
              <div className="card stack-sm" style={{ padding: 14 }}>
                <div className="row between">
                  <b>{draft.subject}</b>
                  <CopyButton
                    text={`${draft.subject}\n\n${draft.body}`}
                    label={t('Copiar', 'Copy')}
                    done={t('Copiado', 'Copied')}
                  />
                </div>
                <p style={{ whiteSpace: 'pre-line' }}>{draft.body}</p>
                <div>
                  <Button
                    size="sm"
                    icon={Send}
                    onClick={() => {
                      setA(log(a, 'email_out', draft.subject));
                      setDraft(null);
                      toast(t('Guardado en el historial', 'Saved to history'));
                    }}
                  >
                    {t('Ya lo envié', 'I sent it')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card title={t('Historial', 'History')}>
        <div className="row" style={{ alignItems: 'end' }}>
          <Field label={t('Tipo', 'Type')}>
            <select
              className="input"
              value={note.type}
              onChange={(e) => setNote({ ...note, type: e.target.value as typeof note.type })}
            >
              <option value="note">{t('Nota', 'Note')}</option>
              <option value="interview">{t('Entrevista o llamada', 'Interview or call')}</option>
              <option value="email_in">{t('Correo recibido', 'Email received')}</option>
              <option value="email_out">{t('Correo enviado', 'Email sent')}</option>
            </select>
          </Field>
          <Field label={t('Cuándo', 'When')}>
            <input
              className="input"
              type="datetime-local"
              value={note.at}
              onChange={(e) => setNote({ ...note, at: e.target.value })}
            />
          </Field>
          <div className="grow">
            <Field label={t('Qué pasó', 'What happened')}>
              <input
                className="input"
                value={note.text}
                onChange={(e) => setNote({ ...note, text: e.target.value })}
              />
            </Field>
          </div>
          <Button
            icon={Plus}
            disabled={!note.text.trim()}
            onClick={() => {
              setA(log(a, note.type, note.text.trim(), new Date(note.at).toISOString()));
              setNote({ ...note, text: '' });
            }}
          >
            {t('Agregar', 'Add')}
          </Button>
        </div>
        <ol className="timeline">
          {[...a.events]
            .sort((x, y) => y.at.localeCompare(x.at))
            .map((e) => {
              const I = ICON[e.type];
              return (
                <li key={e.id}>
                  <span className="ti" aria-hidden>
                    <I />
                  </span>
                  <div className="grow">
                    <span>{e.text}</span>
                    <div className="small muted">
                      <Clock size={11} aria-hidden />{' '}
                      {new Date(e.at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>
                  <IconButton
                    size="sm"
                    icon={X}
                    label={t('Quitar del historial', 'Remove from history')}
                    onClick={() => setA({ ...a, events: a.events.filter((x) => x.id !== e.id) })}
                  />
                </li>
              );
            })}
        </ol>
      </Card>

      <Card
        title={t('Contactos', 'Contacts')}
        action={
          <Button
            size="sm"
            variant="ghost"
            icon={UserPlus}
            onClick={() =>
              setA({
                ...a,
                contacts: [...a.contacts, { id: uid(), name: '', role: '', email: '', link: '' }],
              })
            }
          >
            {t('Agregar', 'Add')}
          </Button>
        }
      >
        {!a.contacts.length && (
          <p className="muted">
            {t(
              'Reclutadores o personas del equipo con quienes habló.',
              'Recruiters or team members you talked to.',
            )}
          </p>
        )}
        {a.contacts.map((c, i) => (
          <div className="row" key={c.id} style={{ flexWrap: 'nowrap', alignItems: 'end' }}>
            {(['name', 'role', 'email', 'link'] as const).map((k) => (
              <div className="grow" key={k}>
                <Field
                  label={
                    {
                      name: t('Nombre', 'Name'),
                      role: t('Rol', 'Role'),
                      email: t('Correo', 'Email'),
                      link: 'LinkedIn',
                    }[k]
                  }
                >
                  <input
                    className="input"
                    value={c[k]}
                    onChange={(e) =>
                      setA({
                        ...a,
                        contacts: a.contacts.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)),
                      })
                    }
                  />
                </Field>
              </div>
            ))}
            <IconButton
              icon={Trash2}
              variant="danger"
              label={t('Quitar contacto', 'Remove contact')}
              onClick={() => setA({ ...a, contacts: a.contacts.filter((_, j) => j !== i) })}
            />
          </div>
        ))}
      </Card>

      <Dialog
        open={closing}
        onClose={() => setClosing(false)}
        title={t('Cerrar proceso', 'Close process')}
        footer={
          <>
            <Button onClick={() => setClosing(false)}>{t('Cancelar', 'Cancel')}</Button>
            <Button variant="primary" onClick={doClose}>
              {t('Cerrar proceso', 'Close process')}
            </Button>
          </>
        }
      >
        <div className="grid">
          <Field label={t('Motivo', 'Reason')}>
            <select
              className="input"
              value={close.reason}
              onChange={(e) => setClose({ ...close, reason: e.target.value })}
            >
              {CLOSE_REASONS.map((r) => (
                <option key={r} value={r}>
                  {reasonLabel(r, t)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('Cuándo', 'When')}
            hint={t(
              'La hora ayuda a ver qué tan rápido respondieron.',
              'The time helps see how fast they answered.',
            )}
          >
            <input
              className="input"
              type="datetime-local"
              value={close.at}
              onChange={(e) => setClose({ ...close, at: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('Nota', 'Note')}>
          <input
            className="input"
            value={close.note}
            onChange={(e) => setClose({ ...close, note: e.target.value })}
          />
        </Field>
        {close.reason === 'rejected' && meta.company && (
          <div className="card flat stack-sm" style={{ padding: 14 }}>
            <b>
              {t(
                `¿Esperar antes de volver a aplicar a ${meta.company}?`,
                `Wait before reapplying to ${meta.company}?`,
              )}
            </b>
            <p className="small muted">
              {t(
                'Opcional. No hay una regla general; guárdelo si la empresa lo indicó o si usted lo decide.',
                'Optional. There is no general rule; save it if the company said so or you decide to.',
              )}
            </p>
            <div className="grid">
              <Field label={t('Hasta', 'Until')}>
                <input
                  className="input"
                  type="date"
                  value={close.wait}
                  onChange={(e) => setClose({ ...close, wait: e.target.value })}
                />
              </Field>
              <Field label={t('Quién lo define', 'Who sets it')}>
                <select
                  className="input"
                  value={close.source}
                  onChange={(e) => setClose({ ...close, source: e.target.value as 'company' | 'self' })}
                >
                  <option value="company">{t('La empresa', 'The company')}</option>
                  <option value="self">{t('Yo', 'Me')}</option>
                </select>
              </Field>
            </div>
            <div className="row">
              {[3, 6, 12].map((m) => (
                <Button
                  key={m}
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const x = new Date(close.at || Date.now());
                    x.setMonth(x.getMonth() + m);
                    setClose({ ...close, wait: ymd(x) });
                  }}
                >
                  {m} {t('meses', 'months')}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

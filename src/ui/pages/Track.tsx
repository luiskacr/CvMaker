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
import { hoursBetween, mergeSteps, PIPELINES, QUICK_STEPS, stepsFrom, uid } from '../../core/pipeline.ts';
import {
  Application,
  CLOSE_REASONS,
  type Draft,
  type EmailRead,
  type JobMeta,
  type ProcessResult,
} from '../../core/schema.ts';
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
import { SaveState, usePerson } from '../shell.tsx';
import { companySlug, fmtDate, today, ymd } from '../format.ts';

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
    rejected: t('track.rejected'),
    no_response: t('track.noResponse'),
    withdrawn: t('track.withdrew'),
    closed: t('track.jobClosed'),
    accepted: t('track.offerAccepted'),
    declined: t('track.offerDeclined'),
    cancelled: t('common.cancelled'),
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
  // Open at first if the process is not known yet; afterwards the person decides.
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
    t('track.companyPortal'),
    'LinkedIn',
    t('track.referral'),
    t('common.email'),
    t('track.recruiter'),
    t('track.jobFair'),
    t('common.other'),
  ];
  const slug = companySlug(meta.company),
    company = slug ? companies[slug] : undefined;

  if (a.closed && !a.appliedAt)
    return (
      <Card title={`${t('common.cancelled')}${a.closed.note ? ` · ${a.closed.note}` : ''}`}>
        <p className="muted">{t('track.youDidNotSendItIt')}</p>
        <div>
          <Button
            icon={RotateCcw}
            onClick={() => setA(log({ ...a, closed: null }, 'reopened', t('common.jobReopened')))}
          >
            {t('common.reopen')}
          </Button>
        </div>
      </Card>
    );
  if (!a.appliedAt)
    return (
      <Card title={t('track.logYourApplication')}>
        <p className="muted">{t('track.savingAJobIsNotApplying')}</p>
        {company?.waitUntil && company.waitUntil > today() && (
          <Callout
            tone="warning"
            title={t('common.waitingForUntil', {
              name: company.name,
              fmtDate: fmtDate(company.waitUntil, lang),
            })}
          >
            {company.source === 'company' ? t('track.theCompanySaidSo') : t('track.youDecidedThis')}{' '}
            {company.note}
          </Callout>
        )}
        <div className="grid">
          <Field label={t('track.dateAndTimeSent')}>
            <input
              className="input"
              type="datetime-local"
              value={form.appliedAt}
              onChange={(e) => setForm({ ...form, appliedAt: e.target.value })}
            />
          </Field>
          <Field label={t('track.channel')}>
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
            label={t('track.cvSent')}
            hint={exports.length ? undefined : t('track.downloadYourTailoredCvToRecord')}
          >
            <select
              className="input"
              value={form.cvFile}
              onChange={(e) => setForm({ ...form, cvFile: e.target.value })}
            >
              <option value="">{t('track.otherNotSure')}</option>
              {exports.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('track.processSteps')} hint={t('track.youCanChangeThemLater')}>
            <select
              className="input"
              value={form.tpl}
              onChange={(e) => setForm({ ...form, tpl: e.target.value })}
            >
              {PIPELINES.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(p.name)}: {p.steps.map(([name]) => t(name)).join(' → ')}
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
              const steps = stepsFrom(form.tpl, t);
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
                  `${t('track.applicationSent')}${form.channel ? ` · ${form.channel}` : ''}`,
                  form.appliedAt,
                ),
              );
              toast(t('track.applicationLogged'));
            }}
          >
            {t('track.logApplication')}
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
        `${t('track.movedTo')} ${next.name}`,
      ),
    );
  };
  const editStep = (i: number, v: Partial<Application['steps'][number]>) =>
    setA({ ...a, steps: a.steps.map((s, j) => (j === i ? { ...s, ...v } : s)) });
  // Inserts before the offer (if any) and never before the current step.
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
            ? `${t('common.closed')} · ${reasonLabel(a.closed.reason, t)}`
            : `${t('track.currentStep')}: ${cur?.name ?? '—'}`
        }
        action={<SaveState {...save} t={t} />}
      >
        <ol className="stepper" aria-label={t('track.processSteps')}>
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
                {t('track.moveTo')} {next.name}
              </Button>
            )}
            <Button
              icon={XCircle}
              onClick={() => {
                setClose({ ...close, at: now() });
                setClosing(true);
              }}
            >
              {t('track.closeProcess')}
            </Button>
          </div>
        ) : (
          <div className="row">
            <Button
              icon={RotateCcw}
              onClick={() => setA(log({ ...a, closed: null }, 'reopened', t('track.processReopened')))}
            >
              {t('common.reopen')}
            </Button>
          </div>
        )}
        {Number.isFinite(hours) && hours >= 0 && hours < 24 && (
          <Callout
            tone="info"
            title={
              hours < 1
                ? t('track.answerUnderAnHour')
                : t('track.answerInHours', { hours: Math.round(hours) })
            }
          >
            {t('track.suchAFastAnswerOftenComes')}
          </Callout>
        )}
        {!a.closed && (
          <div className="grid">
            <Field label={t('common.nextStep')}>
              <input
                className="input"
                value={a.next.text}
                placeholder={t('track.eGWaitForTestResult')}
                onChange={(e) => setA({ ...a, next: { ...a.next, text: e.target.value } })}
              />
            </Field>
            <Field label={t('common.date')} error={overdue ? t('common.overdue') : undefined}>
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
              {t('track.editTheProcess')}
              <span className="muted small"> · {t('track.whenTheyTellYouWhatComes')}</span>
            </span>
          }
        >
          <div className="stack-sm">
            <span className="small muted">{t('track.addAStepBeforeTheOffer')}</span>
            <div className="chips">
              {QUICK_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  className="btn secondary sm"
                  onClick={() => addStep(t(step))}
                >
                  <Plus aria-hidden />
                  {t(step)}
                </button>
              ))}
            </div>
          </div>
          <div className="card flat stack-sm" style={{ padding: 14 }}>
            <Field label={t('track.whatDidTheyTellYouAbout')} hint={t('track.pasteTheEmailOrWriteWhat')}>
              <textarea className="input" rows={2} value={told} onChange={(e) => setTold(e.target.value)} />
            </Field>
            <AiTask<ProcessResult>
              path={`/${id}/jobs/${jobId}`}
              task="process"
              t={t}
              variant="secondary"
              icon={ListPlus}
              label={t('track.buildTheSteps')}
              refine={!!proc}
              body={() => ({ told })}
              onResult={setProc}
            />
            {proc && (
              <div className="stack-sm">
                <span className="small muted">{t('track.suggested')}:</span>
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
                          t('track.processUpdated'),
                        ),
                      );
                      setProc(null);
                      setTold('');
                    }}
                  >
                    {t('track.useTheseSteps')}
                  </Button>
                  <Button variant="ghost" onClick={() => setProc(null)}>
                    {t('common.discard')}
                  </Button>
                </div>
              </div>
            )}
          </div>
          {a.steps.map((s, i) => (
            <div className="row" key={s.id} style={{ flexWrap: 'nowrap' }}>
              <input
                className="input grow"
                aria-label={`${t('track.step')} ${i + 1}`}
                value={s.name}
                onChange={(e) => editStep(i, { name: e.target.value })}
              />
              <select
                className="input"
                style={{ width: 150 }}
                aria-label={t('track.stepType')}
                value={s.category}
                onChange={(e) => editStep(i, { category: e.target.value as typeof s.category })}
              >
                <option value="applied">{t('track.sent')}</option>
                <option value="in_process">{t('common.inProcess')}</option>
                <option value="offer">{t('common.offer')}</option>
              </select>
              <IconButton
                size="sm"
                icon={ArrowUp}
                label={t('common.moveUp')}
                onClick={() => moveStep(i, -1)}
              />
              <IconButton
                size="sm"
                icon={ArrowDown}
                label={t('common.moveDown')}
                onClick={() => moveStep(i, 1)}
              />
              <IconButton
                size="sm"
                icon={Trash2}
                variant="danger"
                label={t('track.removeStep')}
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
            <Button size="sm" variant="ghost" icon={Plus} onClick={() => addStep(t('track.newStep'))}>
              {t('track.addBlankStep')}
            </Button>
          </div>
        </Fold>
        <p className="muted small">
          {t('track.sent2')} {fmtDate(a.appliedAt, lang)}
          {a.channel && ` · ${a.channel}`}
          {a.cvFile && ` · CV: ${a.cvFile}`}
        </p>
      </Card>

      <Card title={t('common.emails')}>
        <Segmented
          label={t('track.emailType')}
          value={mail}
          onChange={setMail}
          items={[
            ['in', t('track.iGotAnEmail'), Inbox],
            ['out', t('track.writeAnEmail'), Mail],
          ]}
        />
        {mail === 'in' ? (
          <>
            <Field label={t('track.emailReceived')} hint={t('track.pasteTheFullEmailAiSeparates')}>
              <textarea className="input" rows={4} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <AiTask<EmailRead>
              path={base}
              task="email"
              t={t}
              icon={MessageSquare}
              variant="secondary"
              label={t('track.readEmail')}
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
                        rejection: t('common.rejection'),
                        interview: t('common.interview'),
                        assessment: t('common.assessment'),
                        request: t('common.request'),
                        offer: t('common.offer'),
                        acknowledgement: t('track.acknowledgement'),
                        other: t('common.other'),
                      }[read.kind]
                    }
                  </Badge>
                  <b>{read.says}</b>
                </div>
                {!!read.mayMean.length && (
                  <div>
                    <span className="small muted">{t('track.itMightMean')}</span>
                    <ul style={{ paddingLeft: 18 }}>
                      {read.mayMean.map((m, i) => (
                        <li key={i}>
                          {m.text}{' '}
                          <Badge>
                            {
                              {
                                low: t('track.lowConfidence'),
                                medium: t('track.mediumConfidence'),
                                high: t('track.highConfidence'),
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
                    <span className="small muted">{t('track.cannotBeKnown')}</span>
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
                      {t('track.moveTo')} {next.name}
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
                      {t('common.closeAs')}{' '}
                      {reasonLabel(read.suggestion.reason || 'rejected', t).toLowerCase()}
                    </Button>
                  )}
                </div>
                {read.waitMentioned && (
                  <Callout tone="info" title={t('track.theEmailMentionsWhenToReapply')}>
                    {read.waitMentioned}
                  </Callout>
                )}
                {read.reply.body && (
                  <div className="card stack-sm" style={{ padding: 14 }}>
                    <div className="row between">
                      <b>{t('track.suggestedReply')}</b>
                      <CopyButton
                        text={`${read.reply.subject}\n\n${read.reply.body}`}
                        label={t('common.copy')}
                        done={t('common.copied')}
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
              <Field label={t('track.purpose')}>
                <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  <option value="followup">{t('track.askAboutStatus')}</option>
                  <option value="thanks">{t('track.thankForTheInterview')}</option>
                  <option value="feedback">{t('track.askForFeedback')}</option>
                  <option value="other">{t('common.other')}</option>
                </select>
              </Field>
              <Field label={t('track.notesOptional')}>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('track.eGWeTalkedAboutThe')}
                />
              </Field>
            </div>
            <AiTask<Draft>
              path={base}
              task="draft"
              t={t}
              icon={Mail}
              variant="secondary"
              label={t('track.writeEmail')}
              body={() => ({ purpose, notes })}
              onResult={setDraft}
            />
            {draft && (
              <div className="card stack-sm" style={{ padding: 14 }}>
                <div className="row between">
                  <b>{draft.subject}</b>
                  <CopyButton
                    text={`${draft.subject}\n\n${draft.body}`}
                    label={t('common.copy')}
                    done={t('common.copied')}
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
                      toast(t('track.savedToHistory'));
                    }}
                  >
                    {t('track.iSentIt')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Card title={t('track.history')}>
        <div className="row" style={{ alignItems: 'end' }}>
          <Field label={t('common.type')}>
            <select
              className="input"
              value={note.type}
              onChange={(e) => setNote({ ...note, type: e.target.value as typeof note.type })}
            >
              <option value="note">{t('track.note')}</option>
              <option value="interview">{t('common.interviewOrCall')}</option>
              <option value="email_in">{t('track.emailReceived')}</option>
              <option value="email_out">{t('track.emailSent')}</option>
            </select>
          </Field>
          <Field label={t('common.when')}>
            <input
              className="input"
              type="datetime-local"
              value={note.at}
              onChange={(e) => setNote({ ...note, at: e.target.value })}
            />
          </Field>
          <div className="grow">
            <Field label={t('track.whatHappened')}>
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
            {t('common.add')}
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
                    label={t('track.removeFromHistory')}
                    onClick={() => setA({ ...a, events: a.events.filter((x) => x.id !== e.id) })}
                  />
                </li>
              );
            })}
        </ol>
      </Card>

      <Card
        title={t('track.contacts')}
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
            {t('common.add')}
          </Button>
        }
      >
        {!a.contacts.length && <p className="muted">{t('track.recruitersOrTeamMembersYouTalked')}</p>}
        {a.contacts.map((c, i) => (
          <div className="row" key={c.id} style={{ flexWrap: 'nowrap', alignItems: 'end' }}>
            {(['name', 'role', 'email', 'link'] as const).map((k) => (
              <div className="grow" key={k}>
                <Field
                  label={
                    {
                      name: t('common.name'),
                      role: t('common.role2'),
                      email: t('common.email'),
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
              label={t('track.removeContact')}
              onClick={() => setA({ ...a, contacts: a.contacts.filter((_, j) => j !== i) })}
            />
          </div>
        ))}
      </Card>

      <Dialog
        open={closing}
        onClose={() => setClosing(false)}
        title={t('track.closeProcess')}
        footer={
          <>
            <Button onClick={() => setClosing(false)}>{t('common.cancel')}</Button>
            <Button variant="primary" onClick={doClose}>
              {t('track.closeProcess')}
            </Button>
          </>
        }
      >
        <div className="grid">
          <Field label={t('track.reason')}>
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
          <Field label={t('common.when')} hint={t('track.theTimeHelpsSeeHowFast')}>
            <input
              className="input"
              type="datetime-local"
              value={close.at}
              onChange={(e) => setClose({ ...close, at: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('track.note')}>
          <input
            className="input"
            value={close.note}
            onChange={(e) => setClose({ ...close, note: e.target.value })}
          />
        </Field>
        {close.reason === 'rejected' && meta.company && (
          <div className="card flat stack-sm" style={{ padding: 14 }}>
            <b>{t('track.waitBeforeReapplyingTo', { company: meta.company })}</b>
            <p className="small muted">{t('track.optionalThereIsNoGeneralRule')}</p>
            <div className="grid">
              <Field label={t('track.until')}>
                <input
                  className="input"
                  type="date"
                  value={close.wait}
                  onChange={(e) => setClose({ ...close, wait: e.target.value })}
                />
              </Field>
              <Field label={t('track.whoSetsIt')}>
                <select
                  className="input"
                  value={close.source}
                  onChange={(e) => setClose({ ...close, source: e.target.value as 'company' | 'self' })}
                >
                  <option value="company">{t('track.theCompany')}</option>
                  <option value="self">{t('track.me')}</option>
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
                  {m} {t('track.months')}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

'use client';
import {
  Banknote,
  Check,
  FileAudio,
  FileUp,
  Lightbulb,
  MessagesSquare,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Interview,
  QUESTION_KINDS,
  type AnswerResult,
  type DebriefResult,
  type InterviewResult,
} from '../../core/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  CopyButton,
  Empty,
  Field,
  Fold,
  Meter,
  Segmented,
  useAutosave,
  useToast,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { addStory, SaveGrowth } from '../growth.tsx';
import { Mock } from '../Mock.tsx';

type Prep = InterviewResult & { warnings?: string[] };
export function InterviewTab({
  base,
  initial,
  stepName,
  t,
  language = 'es',
}: {
  base: string;
  initial: Interview | null;
  stepName: string;
  t: T;
  language?: string;
}) {
  const { id, d, lang } = usePerson(),
    toast = useToast();
  const [transcript, setTranscript] = useState(''),
    [reading, setReading] = useState(false),
    [fileErr, setFileErr] = useState('');
  const [iv, setIv] = useState<Interview>(initial ?? Interview.parse({ stage: stepName })),
    [kind, setKind] = useState<string>('all'),
    [warn, setWarn] = useState<string[]>([]);
  const save = useAutosave(iv, (v) => api(`${base}/interview`, 'PUT', v));
  const ev = useMemo(() => {
    const m = new Map<string, string>();
    d.profile.experience.forEach((x) => {
      m.set(x.id, `${x.title}, ${x.company}`);
      x.bullets.forEach((b) => m.set(b.id, b.text));
    });
    [...d.profile.skills, ...d.profile.certifications, ...d.profile.languages].forEach((x) =>
      m.set(x.id, `${x.label}: ${x.text}`),
    );
    d.profile.projects.forEach((x) => x.bullets.forEach((b) => m.set(b.id, b.text)));
    return m;
  }, [d.profile]);
  const kinds: Record<string, string> = {
    behavioral: t('interviewTab.behavioral'),
    technical: t('interviewTab.technical'),
    role: t('interviewTab.role'),
    motivation: t('interviewTab.motivation'),
    logistics: t('interviewTab.logistics'),
    salary: t('common.salary'),
  };
  const levels: Record<string, string> = {
    basic: t('interviewTab.basic'),
    intermediate: t('interviewTab.intermediate'),
    advanced: t('interviewTab.advanced'),
  };
  const stages = [
    t('interviewTab.hr'),
    t('interviewTab.technical2'),
    t('interviewTab.withTheManager'),
    t('common.panel'),
    t('interviewTab.businessCase'),
    t('interviewTab.final'),
  ];
  const p = iv.prep,
    qs = p?.questions.filter((q) => kind === 'all' || q.kind === kind) ?? [];
  const practiced = p ? p.questions.filter((q) => iv.answers[q.question]?.answer.trim()).length : 0;
  const setAnswer = (q: string, v: Partial<Interview['answers'][string]>) =>
    setIv((cur) => ({
      ...cur,
      answers: {
        ...cur.answers,
        [q]: { ...(cur.answers[q] ?? { answer: '', feedback: null, at: '' }), ...v },
      },
    }));
  return (
    <>
      <Card title={t('interviewTab.prepareTheInterview')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          <Field label={t('interviewTab.interviewType')}>
            <input
              className="input"
              list="iv-stages"
              value={iv.stage}
              onChange={(e) => setIv({ ...iv, stage: e.target.value })}
            />
          </Field>
          <Field label={t('common.contextOptional')} hint={t('interviewTab.whoLengthFormatWhatTheyTold')}>
            <input
              className="input"
              value={iv.context}
              onChange={(e) => setIv({ ...iv, context: e.target.value })}
            />
          </Field>
        </div>
        <datalist id="iv-stages">
          {stages.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <AiTask<Prep>
          path={base}
          task="interview"
          t={t}
          refine={!!p}
          icon={MessagesSquare}
          variant={p ? 'secondary' : 'primary'}
          label={p ? t('interviewTab.prepareAgain') : t('interviewTab.prepareQuestions')}
          before={() => api(`${base}/interview`, 'PUT', iv)}
          body={() => ({ stage: iv.stage, context: iv.context })}
          onResult={(r) => {
            const { warnings, ...prep } = r;
            setWarn(warnings ?? []);
            setIv((cur) => ({ ...cur, prep }));
          }}
        />
        {warn.map((w) => (
          <Callout key={w} tone="warning" title={w} />
        ))}
      </Card>
      {!p ? (
        <Empty icon={MessagesSquare} title={t('interviewTab.practiceBeforeTheInterview')}>
          {t('interviewTab.likelyQuestionsForTheRoleStage')}
        </Empty>
      ) : (
        <>
          {!!p.focus.length && (
            <Callout tone="success" title={t('interviewTab.makeClearInThisInterview')}>
              <ol style={{ paddingLeft: 18 }}>
                {p.focus.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ol>
            </Callout>
          )}
          <Card
            title={t('interviewTab.likelyQuestions')}
            action={
              <span className="muted small">
                {practiced} {t('common.of')} {p.questions.length} {t('interviewTab.practiced')}
              </span>
            }
          >
            <Meter
              value={practiced}
              max={p.questions.length}
              label={`${practiced} / ${p.questions.length}`}
            />
            <div style={{ overflowX: 'auto' }}>
              <Segmented
                label={t('interviewTab.filterQuestions')}
                value={kind}
                onChange={setKind}
                items={[
                  ['all', `${t('interviewTab.all')} ${p.questions.length}`],
                  ...QUESTION_KINDS.filter((k) => p.questions.some((q) => q.kind === k)).map(
                    (k) =>
                      [k, `${kinds[k]} ${p.questions.filter((q) => q.kind === k).length}`] as [
                        string,
                        string,
                      ],
                  ),
                ]}
              />
            </div>
            <div className="stack-sm">
              {qs.map((q) => {
                const a = iv.answers[q.question];
                return (
                  <Fold
                    key={q.question}
                    summary={
                      <>
                        <span className="grow">
                          <b>{q.question}</b>
                        </span>
                        {a?.feedback ? (
                          <Badge tone="success" icon={Check}>
                            {t('interviewTab.practiced2')}
                          </Badge>
                        ) : null}
                        <Badge>{kinds[q.kind]}</Badge>
                        <Badge tone={q.level === 'advanced' ? 'warning' : ''}>{levels[q.level]}</Badge>
                      </>
                    }
                  >
                    {q.why && (
                      <p>
                        <span className="muted small">{t('interviewTab.whatTheyAssess')}: </span>
                        {q.why}
                      </p>
                    )}
                    {q.tips && (
                      <p className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                        <Lightbulb
                          size={16}
                          color="var(--warning)"
                          aria-hidden
                          style={{ flex: 'none', marginTop: 2 }}
                        />
                        <span>{q.tips}</span>
                      </p>
                    )}
                    {q.story && (
                      <div className="card flat stack-sm" style={{ padding: 14 }}>
                        <b className="small">{t('interviewTab.suggestedStoryFromYourExperience')}</b>
                        <p style={{ whiteSpace: 'pre-line' }}>{q.story}</p>
                        {q.evidence.map(
                          (e) =>
                            ev.get(e) && (
                              <span key={e} className="small muted">
                                ↳ {ev.get(e)}
                              </span>
                            ),
                        )}
                        <div>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Check}
                            onClick={async () => {
                              await addStory(id, {
                                title: q.question.slice(0, 80),
                                situation: q.story,
                                task: '',
                                action: '',
                                result: '',
                                tags: kinds[q.kind],
                                evidence: q.evidence,
                                source: 'interview',
                              });
                              toast(t('interviewTab.savedToYourStoryBankProfile'));
                            }}
                          >
                            {t('interviewTab.saveToMyStoryBank')}
                          </Button>
                        </div>
                      </div>
                    )}
                    <Field label={t('common.yourAnswer')} hint={t('interviewTab.writeItAsYouWouldSay')}>
                      <textarea
                        className="input"
                        rows={4}
                        value={a?.answer ?? ''}
                        onChange={(e) => setAnswer(q.question, { answer: e.target.value })}
                      />
                    </Field>
                    <AiTask<AnswerResult>
                      path={base}
                      task="answer"
                      t={t}
                      icon={Sparkles}
                      variant="secondary"
                      label={a?.feedback ? t('common.reviewAgain') : t('interviewTab.reviewMyAnswer')}
                      before={() => api(`${base}/interview`, 'PUT', iv)}
                      body={() => ({ question: q.question, answer: iv.answers[q.question]?.answer ?? '' })}
                      onResult={(r) => setAnswer(q.question, { feedback: r, at: new Date().toISOString() })}
                    />
                    {a?.feedback && (
                      <div className="stack-sm">
                        {!!a.feedback.strengths.length && (
                          <div>
                            <span className="small muted">{t('interviewTab.good')}</span>
                            <ul style={{ paddingLeft: 18 }}>
                              {a.feedback.strengths.map((x) => (
                                <li key={x}>{x}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {!!a.feedback.improve.length && (
                          <div>
                            <span className="small muted">{t('interviewTab.toImprove')}</span>
                            <ul style={{ paddingLeft: 18 }}>
                              {a.feedback.improve.map((x) => (
                                <li key={x}>
                                  {x} <SaveGrowth topic={x} detail={q.question} source="interview" t={t} />
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {a.feedback.better && (
                          <div className="stack-sm">
                            <div className="row between">
                              <span className="small muted">{t('interviewTab.improvedVersion')}</span>
                              <CopyButton
                                text={a.feedback.better}
                                label={t('common.copy')}
                                done={t('common.copied')}
                              />
                            </div>
                            <p className="diff-new" style={{ whiteSpace: 'pre-line' }}>
                              {a.feedback.better}
                            </p>
                            {a.feedback.better.includes('[') && (
                              <p className="small muted">{t('interviewTab.fillInTheBracketedPartsWith')}</p>
                            )}
                          </div>
                        )}
                        {!!a.feedback.followUps.length && (
                          <div>
                            <span className="small muted">{t('interviewTab.theyMightFollowUpWith')}</span>
                            <ul style={{ paddingLeft: 18 }}>
                              {a.feedback.followUps.map((x) => (
                                <li key={x}>{x}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </Fold>
                );
              })}
            </div>
          </Card>
          <Mock base={base} prep={p} iv={iv} setIv={setIv} language={language} t={t} lang={lang} />
          {!!p.askThem.length && (
            <Card
              title={t('interviewTab.questionsToAskThem')}
              action={
                <CopyButton
                  text={p.askThem.map((x) => `- ${x.question}`).join('\n')}
                  label={t('interviewTab.copyAll')}
                  done={t('common.copied2')}
                />
              }
            >
              <div className="list">
                {p.askThem.map((x) => (
                  <div key={x.question}>
                    <b>{x.question}</b>
                    {x.why && <div className="small muted">{x.why}</div>}
                  </div>
                ))}
              </div>
            </Card>
          )}
          {!!p.prepare.length && (
            <Card title={t('interviewTab.reviewBeforehand')}>
              <div className="list">
                {p.prepare.map((x) => (
                  <div key={x.topic}>
                    <b>{x.topic}</b>
                    {x.why && <div className="small muted">{x.why}</div>}
                    {x.how && <div className="small">{x.how}</div>}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
      <Card title={t('interviewTab.afterTheInterview')}>
        <p className="muted">{t('interviewTab.pasteOrUploadTheTranscriptTeams')}</p>
        <div className="row">
          <label className="btn secondary">
            <FileUp aria-hidden />
            {reading ? t('interviewTab.reading') : t('interviewTab.uploadFile')}
            <input
              type="file"
              hidden
              accept=".txt,.vtt,.srt,.md,.docx,.pdf"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setReading(true);
                setFileErr('');
                try {
                  const form = new FormData();
                  form.set('file', f);
                  setTranscript((await api<{ text: string }>(`${base}/extract`, 'POST', form)).text);
                } catch (x) {
                  setFileErr((x as Error).message);
                }
                setReading(false);
              }}
            />
          </label>
          <span className="small muted">.txt · .vtt · .srt · .docx · .pdf</span>
        </div>
        {fileErr && <Callout tone="danger" title={fileErr} />}
        <Field
          label={t('interviewTab.transcript')}
          hint={
            transcript ? `${transcript.length.toLocaleString(lang)} ${t('common.characters')}` : undefined
          }
        >
          <textarea
            className="input"
            rows={5}
            style={{ maxHeight: 320 }}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
          />
        </Field>
        <AiTask<DebriefResult>
          path={base}
          task="debrief"
          t={t}
          icon={FileAudio}
          variant={iv.debriefs.length ? 'secondary' : 'primary'}
          label={t('interviewTab.analyzeInterview')}
          refine={!!iv.debriefs.length}
          before={() => api(`${base}/interview`, 'PUT', iv)}
          body={() => ({ transcript, stage: iv.stage })}
          onResult={(r) => {
            setIv((cur) => ({
              ...cur,
              debriefs: [
                { at: new Date().toISOString(), stage: cur.stage, result: r },
                ...cur.debriefs,
              ].slice(0, 20),
            }));
            setTranscript('');
          }}
        />
        <p className="muted small">{t('interviewTab.theTranscriptIsSavedInThe')}</p>
        {iv.debriefs.map((x, i) => {
          const r = x.result;
          return (
            <Fold
              key={x.at}
              open={i === 0}
              summary={
                <span className="grow">
                  <b>{x.stage || t('common.interview')}</b>
                  <span className="muted small">
                    {' '}
                    · {new Date(x.at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </span>
              }
            >
              <p style={{ whiteSpace: 'pre-line' }}>{r.summary}</p>
              {!!r.asked.length && (
                <div className="stack-sm">
                  <h3>{t('interviewTab.theyAsked')}</h3>
                  <div className="list">
                    {r.asked.map((q, j) => (
                      <div key={j} className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                        <Badge
                          tone={
                            q.how === 'good'
                              ? 'success'
                              : q.how === 'weak'
                                ? 'danger'
                                : q.how === 'ok'
                                  ? 'warning'
                                  : ''
                          }
                        >
                          {
                            {
                              good: t('interviewTab.good'),
                              ok: t('interviewTab.ok'),
                              weak: t('interviewTab.weak'),
                              unknown: '—',
                            }[q.how]
                          }
                        </Badge>
                        <div className="grow">
                          <span>{q.question}</span>
                          {q.note && <div className="small muted">{q.note}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {!!r.wentWell.length && (
                <div>
                  <h3>{t('interviewTab.wentWell')}</h3>
                  <ul style={{ paddingLeft: 18 }}>
                    {r.wentWell.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              {!!r.improve.length && (
                <div className="stack-sm">
                  <h3>{t('interviewTab.toImprove')}</h3>
                  {r.improve.map((m) => (
                    <div key={m.point} className="stack-sm" style={{ gap: 4 }}>
                      <div className="row">
                        <b className="small grow">{m.point}</b>
                        <SaveGrowth topic={m.point} detail={m.better} source="debrief" t={t} />
                      </div>
                      {m.better && <p className="diff-new small">{m.better}</p>}
                    </div>
                  ))}
                </div>
              )}
              {!!r.nextSteps.length && (
                <Callout tone="info" title={t('interviewTab.nextStepsMentioned')}>
                  <ul style={{ paddingLeft: 18 }}>
                    {r.nextSteps.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </Callout>
              )}
              {!!r.learned.length && (
                <div>
                  <h3>{t('interviewTab.whatYouLearnedAboutTheRole')}</h3>
                  <ul style={{ paddingLeft: 18 }}>
                    {r.learned.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
              {r.salary && (
                <p>
                  <span className="muted small">{t('common.salary')}: </span>
                  {r.salary}
                </p>
              )}
              {r.followUp.body && (
                <div className="card stack-sm" style={{ padding: 14 }}>
                  <div className="row between">
                    <b>{t('interviewTab.thankYouEmail')}</b>
                    <CopyButton
                      text={`${r.followUp.subject}\n\n${r.followUp.body}`}
                      label={t('common.copy')}
                      done={t('common.copied')}
                    />
                  </div>
                  <p style={{ whiteSpace: 'pre-line' }}>{r.followUp.body}</p>
                </div>
              )}
              <div>
                <Button
                  icon={NotebookPen}
                  onClick={() => {
                    const date = new Date(x.at).toLocaleDateString(lang);
                    const block = [
                      `## ${x.stage || t('common.interview')} · ${date}`,
                      r.summary,
                      r.nextSteps.length
                        ? `${t('interviewTab.nextSteps')}:\n${r.nextSteps.map((n) => `- ${n}`).join('\n')}`
                        : '',
                      r.salary ? `${t('common.salary')}: ${r.salary}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    setIv((cur) => ({
                      ...cur,
                      notes: [cur.notes.trim(), block].filter(Boolean).join('\n\n'),
                    }));
                    toast(t('interviewTab.addedToNotes'));
                  }}
                >
                  {t('interviewTab.addToNotes')}
                </Button>
              </div>
            </Fold>
          );
        })}
      </Card>
      <Card title={t('interviewTab.interviewNotes')}>
        <textarea
          className="input"
          aria-label={t('interviewTab.interviewNotes')}
          rows={4}
          value={iv.notes}
          placeholder={t('interviewTab.whoAttendedWhatTheyAskedWhat')}
          onChange={(e) => setIv({ ...iv, notes: e.target.value })}
        />
      </Card>
      <Card
        title={t('interviewTab.salaryForThisJob')}
        action={
          <Link className="btn ghost sm" href={`/p/${id}/career?tab=salary`}>
            <Banknote aria-hidden />
            {t('interviewTab.myExpectation')}
          </Link>
        }
      >
        <div className="grid">
          <Field label={t('interviewTab.rangeTheyMentioned')} hint={t('interviewTab.noteWhoSaidItAndIf')}>
            <input
              className="input"
              value={iv.salaryStated}
              onChange={(e) => setIv({ ...iv, salaryStated: e.target.value })}
            />
          </Field>
          <Field label={t('interviewTab.offerReceived')}>
            <input
              className="input"
              value={iv.offer}
              onChange={(e) => setIv({ ...iv, offer: e.target.value })}
            />
          </Field>
        </div>
      </Card>
    </>
  );
}

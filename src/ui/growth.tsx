'use client';
import { BookmarkPlus, Check, Loader2, Plus, SendHorizontal, Sparkles, Trash2, Wand2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CoachReply, Growth, Story } from '../core/schema.ts';
import { getChoice, useProviders } from './AiTask.tsx';
import { api, type T, jsonHeaders } from './api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  Dialog,
  Field,
  Fold,
  IconButton,
  useAutosave,
  useToast,
} from './kit.tsx';
import { SaveState, usePerson } from './shell.tsx';

const uid = () => Math.random().toString(36).slice(2, 10);
/** Adds an improvement topic without opening the Career page. */
export async function addGrowth(person: string, g: Omit<Growth, 'id' | 'created' | 'status'>) {
  const list = await api<Growth[]>(`/${person}/growth`);
  if (list.some((x) => x.topic.trim().toLowerCase() === g.topic.trim().toLowerCase())) return false;
  await api(`/${person}/growth`, 'PUT', [
    ...list,
    { ...g, id: uid(), status: 'open', created: new Date().toISOString() },
  ]);
  return true;
}
export async function addStory(person: string, s: Omit<Story, 'id'>) {
  const list = await api<Story[]>(`/${person}/stories`);
  await api(`/${person}/stories`, 'PUT', [...list, { ...s, id: uid() }]);
}
export function SaveGrowth({
  topic,
  detail,
  source,
  t,
}: {
  topic: string;
  detail?: string;
  source: Growth['source'];
  t: T;
}) {
  const { id } = usePerson(),
    toast = useToast(),
    [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={done ? Check : BookmarkPlus}
      disabled={done}
      onClick={async () => {
        const ok = await addGrowth(id, { topic, detail: detail ?? '', source });
        setDone(true);
        toast(ok ? t('growth.savedToImprovementTopics') : t('growth.alreadyInYourImprovementTopics'));
      }}
    >
      {done ? t('growth.inImprovementTopics') : t('growth.improvementTopic')}
    </Button>
  );
}

/** Improvement topics: what the person decides to work on, from interviews, analysis or the coach. */
export function GrowthCard() {
  const { id, t, lang } = usePerson();
  const [list, setList] = useState<Growth[] | null>(null),
    [topic, setTopic] = useState('');
  useEffect(() => {
    api<Growth[]>(`/${id}/growth`).then(setList, () => setList([]));
  }, [id]);
  const save = useAutosave(
    list,
    (v) => (v ? api(`/${id}/growth`, 'PUT', v) : Promise.resolve()),
    list !== null,
  );
  const src = {
    debrief: t('common.interview'),
    interview: t('growth.practice'),
    career: t('common.analysis'),
    coach: 'Coach',
    manual: t('growth.you'),
  };
  const st = {
    open: [t('growth.toDo'), ''],
    working: [t('growth.workingOnIt'), 'info'],
    done: [t('growth.done'), 'success'],
  } as const;
  if (list === null) return null;
  return (
    <Card title={t('growth.improvementTopics')} action={<SaveState {...save} t={t} />}>
      <p className="muted small">{t('growth.whatYouWantToWorkOn')}</p>
      <form
        className="row"
        style={{ flexWrap: 'nowrap' }}
        onSubmit={(e) => {
          e.preventDefault();
          if (topic.trim()) {
            setList([
              ...list,
              {
                id: uid(),
                topic: topic.trim(),
                detail: '',
                source: 'manual',
                status: 'open',
                created: new Date().toISOString(),
              },
            ]);
            setTopic('');
          }
        }}
      >
        <input
          className="input grow"
          aria-label={t('growth.newImprovementTopic')}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={t('growth.eGQuantifyMentoringResults')}
        />
        <Button type="submit" icon={Plus} disabled={!topic.trim()}>
          {t('common.add')}
        </Button>
      </form>
      {!list.length ? (
        <p className="muted">{t('common.nothingYet')}</p>
      ) : (
        <div className="list">
          {[...list]
            .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
            .map((g) => (
              <div key={g.id} className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                <div className="grow stack-sm" style={{ gap: 2 }}>
                  <span
                    style={
                      g.status === 'done'
                        ? { textDecoration: 'line-through', color: 'var(--fg-muted)' }
                        : undefined
                    }
                  >
                    {g.topic}
                  </span>
                  {g.detail && <span className="small muted">{g.detail}</span>}
                  <span className="small muted">
                    {src[g.source]}
                    {g.created && ` · ${new Date(g.created).toLocaleDateString(lang)}`}
                  </span>
                </div>
                <select
                  className="input"
                  style={{ width: 'auto', minHeight: 30, padding: '2px 26px 2px 8px', fontSize: 13 }}
                  aria-label={t('growth.status')}
                  value={g.status}
                  onChange={(e) =>
                    setList(
                      list.map((x) =>
                        x.id === g.id ? { ...x, status: e.target.value as Growth['status'] } : x,
                      ),
                    )
                  }
                >
                  {(Object.keys(st) as Growth['status'][]).map((k) => (
                    <option key={k} value={k}>
                      {st[k][0]}
                    </option>
                  ))}
                </select>
                <IconButton
                  size="sm"
                  icon={Trash2}
                  variant="danger"
                  label={t('common.remove')}
                  onClick={() => setList(list.filter((x) => x.id !== g.id))}
                />
              </div>
            ))}
        </div>
      )}
    </Card>
  );
}

/** Story bank for interviews (situation, task, action, result). */
export function StoriesCard() {
  const { id, t } = usePerson();
  const [list, setList] = useState<Story[] | null>(null);
  useEffect(() => {
    api<Story[]>(`/${id}/stories`).then(setList, () => setList([]));
  }, [id]);
  const save = useAutosave(
    list,
    (v) => (v ? api(`/${id}/stories`, 'PUT', v) : Promise.resolve()),
    list !== null,
  );
  if (list === null) return null;
  const edit = (i: number, v: Partial<Story>) => setList(list.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const f = (i: number, k: 'situation' | 'task' | 'action' | 'result', label: string) => (
    <Field label={label}>
      <textarea
        className="input"
        rows={2}
        value={list[i][k]}
        onChange={(e) => edit(i, { [k]: e.target.value })}
      />
    </Field>
  );
  return (
    <Card
      title={t('growth.storyBank')}
      action={
        <div className="row">
          <SaveState {...save} t={t} />
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            onClick={() =>
              setList([
                ...list,
                {
                  id: uid(),
                  title: '',
                  situation: '',
                  task: '',
                  action: '',
                  result: '',
                  tags: '',
                  evidence: [],
                  source: 'manual',
                },
              ])
            }
          >
            {t('common.add')}
          </Button>
        </div>
      }
    >
      <p className="muted small">{t('growth.yourBestStoriesForBehavioralQuestions')}</p>
      {!list.length && <p className="muted">{t('growth.saveThemFromInterviewPrepOr')}</p>}
      {list.map((s, i) => (
        <Fold
          key={s.id}
          open={!s.title}
          summary={
            <span className="grow">
              <b>{s.title || t('growth.untitledStory')}</b>
              {s.tags && <span className="muted small"> · {s.tags}</span>}
            </span>
          }
        >
          <div className="grid">
            <Field label={t('growth.title')}>
              <input
                className="input"
                value={s.title}
                onChange={(e) => edit(i, { title: e.target.value })}
                placeholder={t('growth.eGReportsFrom40S')}
              />
            </Field>
            <Field label={t('growth.goodFor')}>
              <input
                className="input"
                value={s.tags}
                onChange={(e) => edit(i, { tags: e.target.value })}
                placeholder={t('growth.leadershipPerformanceConflict')}
              />
            </Field>
          </div>
          {f(i, 'situation', t('growth.situation'))}
          {f(i, 'task', t('growth.task'))}
          {f(i, 'action', t('growth.actionWhatYouDid'))}
          {f(i, 'result', t('growth.result'))}
          <div>
            <Button
              size="sm"
              variant="danger"
              icon={Trash2}
              onClick={() => setList(list.filter((_, j) => j !== i))}
            >
              {t('common.remove')}
            </Button>
          </div>
        </Fold>
      ))}
    </Card>
  );
}

type Msg = { id: string; role: 'user' | 'assistant'; text: string };
/** Achievement coach per position: questions to uncover and measure what the person did. */
export function Coach({
  open,
  onClose,
  exp,
  title,
  onAdd,
  t,
}: {
  open: boolean;
  onClose: () => void;
  exp: string;
  title: string;
  onAdd: (text: string) => void;
  t: T;
}) {
  const { id } = usePerson(),
    providers = useProviders(id),
    toast = useToast();
  const [msgs, setMsgs] = useState<Msg[]>([]),
    [props, setProps] = useState<CoachReply['proposals']>([]),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController | null>(null);
  const installed = providers?.filter((p) => p.installed) ?? [],
    ch = getChoice(),
    current = installed.find((p) => p.id === ch.provider) ?? installed[0];
  const send = useCallback(
    async (q: string) => {
      if (!current || busy) return;
      setBusy(true);
      setError('');
      setText('');
      abort.current = new AbortController();
      if (q) setMsgs((m) => [...m, { id: 'tmp', role: 'user', text: q }]);
      try {
        const r = await fetch(`/api/people/${id}/coach/${exp}`, {
          method: 'POST',
          headers: jsonHeaders(),
          body: JSON.stringify({
            message: q,
            provider: current.id,
            model: current.id === ch.provider ? ch.model : '',
          }),
          signal: abort.current.signal,
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
        setMsgs(j.history);
        if (j.proposals?.length) setProps((p) => [...j.proposals, ...p]);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message);
        setMsgs((m) => m.filter((x) => x.id !== 'tmp'));
      }
      setBusy(false);
    },
    [current, busy, id, exp, ch.provider, ch.model],
  );
  useEffect(() => {
    if (!open) return;
    api<Msg[]>(`/${id}/coach/${exp}`).then(
      (h) => {
        setMsgs(h);
      },
      () => {},
    );
  }, [open, id, exp]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs, busy]);
  return (
    <Dialog
      wide
      open={open}
      onClose={() => {
        abort.current?.abort();
        onClose();
      }}
      title={`${t('growth.achievementCoach')} · ${title}`}
      description={t('growth.itAsksQuestionsToUncoverWhat')}
    >
      {providers !== null && !current ? (
        <Callout title={t('growth.connectAnAiToUseThe')}>
          <Link href={`/p/${id}/settings#ia`}>{t('common.connectAi')}</Link>
        </Callout>
      ) : (
        <div
          className="grid"
          style={{ gridTemplateColumns: 'minmax(0,3fr) minmax(0,2fr)', alignItems: 'start' }}
        >
          <div className="chat" style={{ height: '56vh' }}>
            <div className="chat-log">
              {!msgs.length && !busy && (
                <div className="stack-sm" style={{ justifyItems: 'start' }}>
                  <p className="muted">{t('growth.tellItInYourOwnWords')}</p>
                  <Button variant="primary" icon={Sparkles} onClick={() => send('')}>
                    {t('common.start')}
                  </Button>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={m.id + i} className={`bubble ${m.role}`}>
                  {m.text}
                </div>
              ))}
              {busy && (
                <div className="bubble assistant row" role="status">
                  <Loader2 className="spin" size={16} aria-hidden />
                  {t('common.thinking')}
                </div>
              )}
              <div ref={end} />
            </div>
            {error && <Callout tone="danger" title={error} />}
            <form
              className="chat-input"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) void send(text.trim());
              }}
            >
              <textarea
                className="input"
                rows={1}
                aria-label={t('common.yourAnswer')}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (text.trim()) void send(text.trim());
                  }
                }}
                placeholder={t('growth.answerHereEnterToSend')}
              />
              <Button type="submit" variant="primary" icon={SendHorizontal} disabled={!text.trim() || busy}>
                {t('common.send')}
              </Button>
            </form>
          </div>
          <div className="stack-sm">
            <h3>{t('growth.suggestedAchievements')}</h3>
            {!props.length && <p className="muted small">{t('growth.theyAppearOnceTheCoachHas')}</p>}
            {props.map((x, i) => (
              <div key={i} className="card stack-sm" style={{ padding: 12 }}>
                <p className="diff-new">{x.text}</p>
                {x.estimated && <Badge tone="warning">{t('growth.estimatedFigure')}</Badge>}
                {x.basis && <p className="small muted">{x.basis}</p>}
                {x.measure && (
                  <p className="small">
                    {t('growth.howToConfirmIt')}: {x.measure}
                  </p>
                )}
                <div className="row">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={Wand2}
                    onClick={() => {
                      onAdd(x.text);
                      setProps(props.filter((_, j) => j !== i));
                      toast(t('growth.addedToThePosition'));
                    }}
                  >
                    {t('growth.addToPosition')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setProps(props.filter((_, j) => j !== i))}>
                    {t('common.discard')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}

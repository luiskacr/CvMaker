'use client';
import { BookmarkPlus, Check, Loader2, Plus, SendHorizontal, Sparkles, Trash2, Wand2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CoachReply, Growth, Story } from '../lib/schema.ts';
import { getChoice, useProviders } from './AiTask.tsx';
import { api, type T } from './api.ts';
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
/** Agrega un tema de mejora sin abrir la página de Carrera. */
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
        toast(
          ok
            ? t('Guardado en temas de mejora', 'Saved to improvement topics')
            : t('Ya estaba en sus temas de mejora', 'Already in your improvement topics'),
        );
      }}
    >
      {done ? t('En temas de mejora', 'In improvement topics') : t('Tema de mejora', 'Improvement topic')}
    </Button>
  );
}

/** Temas de mejora: lo que la persona decide trabajar, venga de entrevistas, análisis o el coach. */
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
    debrief: t('Entrevista', 'Interview'),
    interview: t('Práctica', 'Practice'),
    career: t('Análisis', 'Analysis'),
    coach: 'Coach',
    manual: t('Usted', 'You'),
  };
  const st = {
    open: [t('Pendiente', 'To do'), ''],
    working: [t('Trabajando', 'Working on it'), 'info'],
    done: [t('Logrado', 'Done'), 'success'],
  } as const;
  if (list === null) return null;
  return (
    <Card title={t('Temas de mejora', 'Improvement topics')} action={<SaveState {...save} t={t} />}>
      <p className="muted small">
        {t(
          'Lo que quiere trabajar. Se guardan desde entrevistas, prácticas, el análisis de carrera o a mano.',
          'What you want to work on. Saved from interviews, practice, the career analysis or by hand.',
        )}
      </p>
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
          aria-label={t('Nuevo tema de mejora', 'New improvement topic')}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={t('Ej.: cuantificar resultados de mentoría', 'E.g.: quantify mentoring results')}
        />
        <Button type="submit" icon={Plus} disabled={!topic.trim()}>
          {t('Agregar', 'Add')}
        </Button>
      </form>
      {!list.length ? (
        <p className="muted">{t('Nada todavía.', 'Nothing yet.')}</p>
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
                  aria-label={t('Estado', 'Status')}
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
                  label={t('Quitar', 'Remove')}
                  onClick={() => setList(list.filter((x) => x.id !== g.id))}
                />
              </div>
            ))}
        </div>
      )}
    </Card>
  );
}

/** Banco de historias para entrevistas (situación, tarea, acción, resultado). */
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
      title={t('Banco de historias', 'Story bank')}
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
            {t('Agregar', 'Add')}
          </Button>
        </div>
      }
    >
      <p className="muted small">
        {t(
          'Sus mejores historias para preguntas de comportamiento. Se usan al preparar entrevistas.',
          'Your best stories for behavioral questions. Used when preparing interviews.',
        )}
      </p>
      {!list.length && (
        <p className="muted">
          {t(
            'Guárdelas desde la preparación de entrevistas o agréguelas aquí.',
            'Save them from interview prep or add them here.',
          )}
        </p>
      )}
      {list.map((s, i) => (
        <Fold
          key={s.id}
          open={!s.title}
          summary={
            <span className="grow">
              <b>{s.title || t('Historia sin título', 'Untitled story')}</b>
              {s.tags && <span className="muted small"> · {s.tags}</span>}
            </span>
          }
        >
          <div className="grid">
            <Field label={t('Título', 'Title')}>
              <input
                className="input"
                value={s.title}
                onChange={(e) => edit(i, { title: e.target.value })}
                placeholder={t('Ej.: Reportes de 40 s a 2 s', 'E.g.: Reports from 40 s to 2 s')}
              />
            </Field>
            <Field label={t('Sirve para', 'Good for')}>
              <input
                className="input"
                value={s.tags}
                onChange={(e) => edit(i, { tags: e.target.value })}
                placeholder={t('liderazgo, rendimiento, conflicto', 'leadership, performance, conflict')}
              />
            </Field>
          </div>
          {f(i, 'situation', t('Situación', 'Situation'))}
          {f(i, 'task', t('Tarea', 'Task'))}
          {f(i, 'action', t('Acción (qué hizo usted)', 'Action (what you did)'))}
          {f(i, 'result', t('Resultado', 'Result'))}
          <div>
            <Button
              size="sm"
              variant="danger"
              icon={Trash2}
              onClick={() => setList(list.filter((_, j) => j !== i))}
            >
              {t('Quitar', 'Remove')}
            </Button>
          </div>
        </Fold>
      ))}
    </Card>
  );
}

type Msg = { id: string; role: 'user' | 'assistant'; text: string };
/** Coach de logros por puesto: preguntas para descubrir y medir lo que la persona hizo. */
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
          headers: { 'content-type': 'application/json' },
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
      title={`${t('Coach de logros', 'Achievement coach')} · ${title}`}
      description={t(
        'Le hace preguntas para descubrir qué logró, cuánto y para quién. Si no tiene cifras exactas, le ayuda a estimarlas con honestidad.',
        'It asks questions to uncover what you achieved, how much and for whom. Without exact figures, it helps you estimate honestly.',
      )}
    >
      {providers !== null && !current ? (
        <Callout title={t('Conecte una IA para usar el coach', 'Connect an AI to use the coach')}>
          <Link href={`/p/${id}/settings#ia`}>{t('Conectar IA', 'Connect AI')}</Link>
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
                  <p className="muted">
                    {t(
                      'Cuente con sus palabras; el coach pregunta lo que falta.',
                      'Tell it in your own words; the coach asks what is missing.',
                    )}
                  </p>
                  <Button variant="primary" icon={Sparkles} onClick={() => send('')}>
                    {t('Empezar', 'Start')}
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
                  {t('Pensando…', 'Thinking…')}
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
                aria-label={t('Su respuesta', 'Your answer')}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (text.trim()) void send(text.trim());
                  }
                }}
                placeholder={t('Responda aquí… (Enter para enviar)', 'Answer here… (Enter to send)')}
              />
              <Button type="submit" variant="primary" icon={SendHorizontal} disabled={!text.trim() || busy}>
                {t('Enviar', 'Send')}
              </Button>
            </form>
          </div>
          <div className="stack-sm">
            <h3>{t('Logros propuestos', 'Suggested achievements')}</h3>
            {!props.length && (
              <p className="muted small">
                {t(
                  'Aparecen cuando el coach tenga suficiente información.',
                  'They appear once the coach has enough information.',
                )}
              </p>
            )}
            {props.map((x, i) => (
              <div key={i} className="card stack-sm" style={{ padding: 12 }}>
                <p className="diff-new">{x.text}</p>
                {x.estimated && <Badge tone="warning">{t('Cifra estimada', 'Estimated figure')}</Badge>}
                {x.basis && <p className="small muted">{x.basis}</p>}
                {x.measure && (
                  <p className="small">
                    {t('Cómo confirmarlo', 'How to confirm it')}: {x.measure}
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
                      toast(t('Agregado al puesto', 'Added to the position'));
                    }}
                  >
                    {t('Agregar al puesto', 'Add to position')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setProps(props.filter((_, j) => j !== i))}>
                    {t('Descartar', 'Discard')}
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

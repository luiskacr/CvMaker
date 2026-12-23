'use client';
import {
  Bot,
  Clipboard,
  CornerDownLeft,
  FolderOpen,
  Loader2,
  MessageSquare,
  Plug,
  RotateCcw,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { ProviderStatus } from '../lib/providers.ts';
import type { Task } from '../lib/tasks.ts';
import { api, type T } from './api.ts';
import { Button, Callout, CopyButton, IconButton, Segmented } from './kit.tsx';

type Mode = 'direct' | 'agent' | 'chat';
let cached: Promise<ProviderStatus[]> | null = null;
/** Programas de IA instalados en el equipo (se consulta una vez por sesión de la página). */
export function useProviders(id: string, refresh = 0) {
  const [list, setList] = useState<ProviderStatus[] | null>(null);
  useEffect(() => {
    if (refresh || !cached)
      cached = api<ProviderStatus[]>(`/${id}/ai${refresh ? '/refresh' : ''}`).catch(() => []);
    void cached.then(setList);
  }, [id, refresh]);
  return list;
}
export const getChoice = () =>
  typeof localStorage === 'undefined'
    ? { provider: '', model: '' }
    : {
        provider: localStorage.getItem('cvmaker.provider') ?? '',
        model: localStorage.getItem(`cvmaker.model.${localStorage.getItem('cvmaker.provider') ?? ''}`) ?? '',
      };

/** Pedir algo a la IA: directo con un programa instalado, con un agente en la carpeta o copiando y pegando en un chat. */
export function AiTask<R>({
  path,
  task,
  label,
  t,
  before,
  body,
  onResult,
  variant = 'primary',
  icon = Bot,
  refine = false,
}: {
  path: string;
  task: Task;
  label: string;
  t: T;
  before?: () => Promise<unknown>;
  body?: () => object;
  onResult: (r: R) => void;
  variant?: 'primary' | 'secondary';
  icon?: typeof Bot;
  /** Hay un resultado: permite pedir cambios y rehacerlo a partir de él. */ refine?: boolean;
}) {
  const person = path.split('/')[1];
  const providers = useProviders(person);
  const [open, setOpen] = useState(false),
    [job, setJob] = useState<{ prompt: string; command: string } | null>(null),
    [mode, setMode] = useState<Mode>('direct');
  const [text, setText] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [secs, setSecs] = useState(0),
    [choice, setChoice] = useState({ provider: '', model: '' });
  const abort = useRef<AbortController | null>(null);
  // Indicaciones para rehacer el resultado; se guardan por tarea para seguir iterando después.
  const key = `cvmaker.refine.${path}.${task}`;
  const [asks, setAsks] = useState<string[]>([]),
    [ask, setAsk] = useState(''),
    sending = useRef<string[]>([]);
  useEffect(() => {
    try {
      setAsks(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      setAsks([]);
    }
  }, [key]);
  const saveAsks = (v: string[]) => {
    setAsks(v);
    localStorage.setItem(key, JSON.stringify(v));
  };
  const payload = () => ({ ...(body?.() ?? {}), feedback: sending.current });
  useEffect(() => {
    const m = localStorage.getItem('cvmaker.ai');
    if (m === 'chat' || m === 'agent' || m === 'direct') setMode(m);
    setChoice(getChoice());
  }, []);
  useEffect(() => {
    if (!busy) return;
    setSecs(0);
    const h = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(h);
  }, [busy]);
  const installed = providers?.filter((p) => p.installed) ?? [];
  const current = installed.find((p) => p.id === choice.provider) ?? installed[0];
  const effective: Mode = mode === 'direct' && !current ? 'chat' : mode;
  const pick = (m: Mode) => {
    setMode(m);
    localStorage.setItem('cvmaker.ai', m);
  };
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    }
    setBusy(false);
  };
  const load = (v?: string) =>
    run(async () => {
      onResult(await api<R>(`${path}/result/${task}`, 'POST', { text: v }));
      setJob(null);
      setText('');
      setOpen(false);
      if (sending.current.length) {
        saveAsks(sending.current);
        setAsk('');
      }
    });
  const direct = () =>
    run(async () => {
      await before?.();
      abort.current = new AbortController();
      const r = await fetch(`/api/people${path}/run/${task}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...payload(),
          provider: current!.id,
          model: current!.id === choice.provider ? choice.model : '',
        }),
        signal: abort.current.signal,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      onResult(j as R);
      setOpen(false);
      if (sending.current.length) {
        saveAsks(sending.current);
        setAsk('');
      }
    });
  const prepare = () =>
    run(async () => {
      await before?.();
      setJob(await api(`${path}/task/${task}`, 'POST', payload()));
    });
  const start = (feedback: string[]) => {
    sending.current = feedback;
    if (effective === 'direct') void direct();
    else {
      setJob(null);
      setOpen(true);
      void prepare();
    }
  };
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  if (busy && effective === 'direct' && !job)
    return (
      <div className="card flat row" style={{ padding: 14 }} role="status">
        <Loader2 className="spin" size={18} aria-hidden />
        <span className="grow">
          {t('Trabajando con', 'Working with')} {current?.name}… <span className="muted">{time}</span>
        </span>
        <Button size="sm" variant="ghost" icon={X} onClick={() => abort.current?.abort()}>
          {t('Cancelar', 'Cancel')}
        </Button>
      </div>
    );
  if (!open)
    return (
      <div className="stack-sm">
        <div className="row">
          <Button
            variant={variant}
            icon={icon}
            loading={busy}
            disabled={providers === null && mode === 'direct'}
            onClick={() => start([])}
          >
            {label}
          </Button>
          <button
            className="btn ghost sm"
            onClick={() => setOpen(true)}
            title={t('Cambiar cómo usar la IA', 'Change how to use AI')}
          >
            {effective === 'direct' ? (
              <>
                <Plug aria-hidden />
                {current?.name}
              </>
            ) : effective === 'agent' ? (
              <>
                <FolderOpen aria-hidden />
                {t('Agente', 'Agent')}
              </>
            ) : (
              <>
                <MessageSquare aria-hidden />
                {t('Chat', 'Chat')}
              </>
            )}
          </button>
        </div>
        {error && <Callout tone="danger" title={error} />}
        {refine && (
          <form
            className="refine"
            onSubmit={(e) => {
              e.preventDefault();
              if (ask.trim()) start([...asks, ask.trim()]);
            }}
          >
            <span className="small muted">
              {t(
                '¿No va por donde quiere? Pida cambios y la IA lo rehace a partir de este resultado.',
                'Not quite right? Ask for changes and AI redoes it from this result.',
              )}
            </span>
            {asks.length > 0 && (
              <ol className="asks">
                {asks.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ol>
            )}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input
                className="input grow"
                aria-label={t('Qué quiere cambiar', 'What to change')}
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
                placeholder={t(
                  'Ej.: enfóquelo en liderazgo, no en lo técnico',
                  'E.g.: focus on leadership, not technical skills',
                )}
                maxLength={2000}
              />
              <Button type="submit" icon={CornerDownLeft} disabled={!ask.trim() || busy}>
                {t('Ajustar', 'Refine')}
              </Button>
              {asks.length > 0 && (
                <Button
                  variant="ghost"
                  icon={RotateCcw}
                  onClick={() => saveAsks([])}
                  title={t('Olvidar los pedidos anteriores', 'Forget previous requests')}
                >
                  {t('Empezar de cero', 'Start over')}
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    );
  return (
    <div className="card flat stack" style={{ padding: 16 }}>
      <div className="row between">
        <Segmented
          label={t('Cómo usar la IA', 'How to use AI')}
          value={effective}
          onChange={(m) => {
            pick(m);
            if (m !== 'direct' && !job) prepare();
          }}
          items={[
            ['direct', t('Directo', 'Direct'), Plug],
            ['agent', t('Agente', 'Agent'), FolderOpen],
            ['chat', t('Chat', 'Chat'), MessageSquare],
          ]}
        />
        <IconButton
          size="sm"
          icon={X}
          label={t('Cerrar', 'Close')}
          onClick={() => {
            setOpen(false);
            setJob(null);
          }}
        />
      </div>
      {effective === 'direct' &&
        (installed.length ? (
          <div className="stack-sm">
            <p className="muted small">
              {t(
                'CvMaker usa el programa instalado en su computadora con su propia sesión. No necesita clave.',
                'CvMaker uses the program installed on your computer with your own session. No key needed.',
              )}
            </p>
            <div className="row">
              <select
                className="input"
                style={{ width: 'auto' }}
                aria-label={t('Programa de IA', 'AI program')}
                value={current?.id}
                onChange={(e) => {
                  localStorage.setItem('cvmaker.provider', e.target.value);
                  setChoice(getChoice());
                }}
              >
                {installed.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.beta ? ' (beta)' : ''}
                  </option>
                ))}
              </select>
              <Button variant="primary" icon={icon} onClick={direct}>
                {label}
              </Button>
            </div>
            <Link className="small" href={`/p/${person}/settings#ia`}>
              {t('Ajustar modelos y probar conexiones', 'Set models and test connections')}
            </Link>
          </div>
        ) : (
          mode === 'direct' && (
            <Callout title={t('No encontramos programas de IA instalados', 'No AI programs found')}>
              <Link href={`/p/${person}/settings#ia`}>
                {t(
                  'Ver cómo conectar Claude, Codex, Gemini, Grok u Ollama',
                  'See how to connect Claude, Codex, Gemini, Grok or Ollama',
                )}
              </Link>
            </Callout>
          )
        ))}
      {effective !== 'direct' && !job && <p className="muted">{t('Preparando…', 'Preparing…')}</p>}
      {effective === 'agent' && job && (
        <ol className="steps">
          <li>
            <div>
              <b>{t('Abra la carpeta CvMaker', 'Open the CvMaker folder')}</b>
              <p className="muted small">
                {t('En Claude Code, Codex u otro agente.', 'In Claude Code, Codex or another agent.')}
              </p>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('Pegue esta orden', 'Paste this instruction')}</b>
              <div className="code">
                <code>{job.command}</code>
                <CopyButton text={job.command} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />
              </div>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('Cuando termine, cargue el resultado', 'When it finishes, load the result')}</b>
              <div>
                <Button variant="primary" loading={busy} onClick={() => load()}>
                  {t('Cargar resultado', 'Load result')}
                </Button>
              </div>
            </div>
          </li>
        </ol>
      )}
      {effective === 'chat' && job && (
        <ol className="steps">
          <li>
            <div className="stack-sm">
              <b>{t('Copie las instrucciones', 'Copy the instructions')}</b>
              <div>
                <CopyButton
                  size="md"
                  text={job.prompt}
                  label={t('Copiar instrucciones', 'Copy instructions')}
                  done={t('Copiadas', 'Copied')}
                />
              </div>
            </div>
          </li>
          <li>
            <div>
              <b>
                {t(
                  'Péguelas en ChatGPT, Claude u otro chat',
                  'Paste them into ChatGPT, Claude or another chat',
                )}
              </b>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('Pegue aquí la respuesta', 'Paste the answer here')}</b>
              <textarea
                className="input"
                aria-label={t('Respuesta del chat', 'Chat answer')}
                rows={3}
                style={{ maxHeight: 180 }}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="row">
                <Button variant="primary" loading={busy} disabled={!text.trim()} onClick={() => load(text)}>
                  {t('Usar respuesta', 'Use answer')}
                </Button>
                <Button
                  variant="ghost"
                  icon={Clipboard}
                  onClick={() => run(async () => setText(await navigator.clipboard.readText()))}
                >
                  {t('Pegar', 'Paste')}
                </Button>
              </div>
            </div>
          </li>
        </ol>
      )}
      {error && <Callout tone="danger" title={error} />}
      <p className="muted small">
        {t(
          'El texto incluye datos de su perfil y se envía al proveedor de la IA que elija.',
          'The text includes your profile data and is sent to the AI provider you choose.',
        )}
      </p>
    </div>
  );
}

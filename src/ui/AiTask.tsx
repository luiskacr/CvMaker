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
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { McpAppStatus, ProviderStatus } from '../core/ai-providers.ts';
import type { Task } from '../core/ai-tasks.ts';
import { TASK_USE } from '../core/ai-routing.ts';
import { api, type T, jsonHeaders } from './api.ts';
import { fallbackNote, useAiMode, useAiPrefs, useAiRoute } from './ai.tsx';
import { Button, Callout, CopyButton, IconButton, Segmented, useToast } from './kit.tsx';

type Mode = 'direct' | 'agent' | 'chat';
let cached: Promise<ProviderStatus[]> | null = null;
/** AI programs installed on this computer (checked once per page session). */
/** Chat apps connected over MCP (checked when needed). */
function useConnectedApps(id: string, active: boolean) {
  const [apps, setApps] = useState<McpAppStatus[]>([]);
  useEffect(() => {
    if (!active) return;
    api<McpAppStatus[]>(`/${id}/ai/apps`).then(
      (l) => setApps(l.filter((a) => a.connected)),
      () => setApps([]),
    );
  }, [id, active]);
  return apps;
}

export function useProviders(id: string, refresh = 0) {
  const [list, setList] = useState<ProviderStatus[] | null>(null);
  useEffect(() => {
    if (refresh || !cached)
      cached = api<ProviderStatus[]>(`/${id}/ai${refresh ? '/refresh' : ''}`).catch(() => []);
    void cached.then(setList);
  }, [id, refresh]);
  return list;
}

/** Asks the AI for something: directly with an installed program, with an agent in the folder, or by copying into a chat. */
export function AiTask<R>({
  path,
  task,
  label,
  t,
  before,
  body,
  onResult,
  variant = 'primary',
  icon = Sparkles,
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
  /** There is a result: lets the person ask for changes and redo it from there. */ refine?: boolean;
}) {
  const person = path.split('/')[1];
  const providers = useProviders(person);
  const [open, setOpen] = useState(false),
    [job, setJob] = useState<{ prompt: string; command: string } | null>(null),
    [aiMode, setAiMode] = useAiMode();
  // "auto" in Settings is the direct connection here.
  const mode: Mode = aiMode === 'chat' || aiMode === 'agent' ? aiMode : 'direct';
  const [text, setText] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [secs, setSecs] = useState(0);
  const use = TASK_USE[task];
  const route = useAiRoute(use, providers);
  const [prefs, savePrefs] = useAiPrefs();
  const toast = useToast();
  const abort = useRef<AbortController | null>(null);
  // Change requests for redoing the result; stored per task to keep iterating later.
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
    if (!busy) return;
    setSecs(0);
    const h = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(h);
  }, [busy]);
  const installed = providers?.filter((p) => p.installed) ?? [];
  // The first program of the route does the work; the next ones take over if it fails.
  const current = installed.find((p) => p.id === route[0]?.id);
  const effective: Mode = mode === 'direct' && !current ? 'chat' : mode;
  const pick = (m: Mode) => setAiMode(m === 'direct' ? 'auto' : m);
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
        headers: jsonHeaders(),
        body: JSON.stringify({ ...payload(), route }),
        signal: abort.current.signal,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      onResult(j as R);
      const note = fallbackNote(r, providers, t);
      if (note) toast(note);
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
  // With a connected chat app, its result is loaded as soon as it arrives.
  const apps = useConnectedApps(person, effective === 'agent');
  useEffect(() => {
    if (effective !== 'agent' || !job || !open || !apps.length) return;
    const timer = setInterval(async () => {
      const r = await api<{ ready: boolean }>(`${path}/status/${task}`).catch(() => ({ ready: false }));
      if (r.ready) {
        clearInterval(timer);
        void load();
      }
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effective, job, open, apps.length, path, task]);
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  if (aiMode === 'off')
    return (
      <p className="ai-off small muted">
        <Sparkles aria-hidden />
        <span>
          {t('ai.offNote', { action: label })} <Link href={`/p/${person}/settings#ia`}>{t('ai.turnOn')}</Link>
        </span>
      </p>
    );
  if (busy && effective === 'direct' && !job)
    return (
      <div className="card flat row" style={{ padding: 14 }} role="status">
        <Loader2 className="spin" size={18} aria-hidden />
        <span className="grow">
          {t('aiTask.workingWith')} {current?.name}… <span className="muted">{time}</span>
        </span>
        <Button size="sm" variant="ghost" icon={X} onClick={() => abort.current?.abort()}>
          {t('common.cancel')}
        </Button>
      </div>
    );
  if (!open)
    return (
      <div className="stack-sm">
        <div className="row ai-row">
          <Button
            variant={variant}
            icon={icon}
            loading={busy}
            disabled={providers === null && mode === 'direct'}
            onClick={() => start([])}
          >
            {label}
          </Button>
          <button className="btn ghost sm" onClick={() => setOpen(true)} title={t('aiTask.changeHowToUseAi')}>
            <Sparkles aria-hidden />
            {effective === 'direct'
              ? t('ai.chipAuto', { name: current?.name ?? '' })
              : effective === 'agent'
                ? t('ai.chipAgent')
                : t('ai.chipChat')}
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
            <span className="small muted">{t('aiTask.notQuiteRightAskForChanges')}</span>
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
                aria-label={t('aiTask.whatToChange')}
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
                placeholder={t('aiTask.eGFocusOnLeadershipNot')}
                maxLength={2000}
              />
              <Button type="submit" icon={CornerDownLeft} disabled={!ask.trim() || busy}>
                {t('aiTask.refine')}
              </Button>
              {asks.length > 0 && (
                <Button
                  variant="ghost"
                  icon={RotateCcw}
                  onClick={() => saveAsks([])}
                  title={t('aiTask.forgetPreviousRequests')}
                >
                  {t('aiTask.startOver')}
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
          label={t('aiTask.howToUseAi')}
          value={effective}
          onChange={(m) => {
            pick(m);
            if (m !== 'direct' && !job) prepare();
          }}
          items={[
            ['direct', t('ai.modeAuto'), Plug],
            ['chat', t('ai.modeChat'), MessageSquare],
            ['agent', t('ai.modeAgent'), FolderOpen],
          ]}
        />
        <IconButton
          size="sm"
          icon={X}
          label={t('aiTask.close')}
          onClick={() => {
            setOpen(false);
            setJob(null);
          }}
        />
      </div>
      {effective === 'direct' &&
        (installed.length ? (
          <div className="stack-sm">
            <p className="muted small">{t('aiTask.cvmakerUsesTheProgramInstalledOn')}</p>
            <div className="row">
              <select
                className="input"
                style={{ width: 'auto' }}
                aria-label={t('aiTask.aiProgram')}
                value={current?.id}
                onChange={(e) => savePrefs({ ...prefs, uses: { ...prefs.uses, [use]: e.target.value } })}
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
              {t('aiTask.setModelsAndTestConnections')}
            </Link>
          </div>
        ) : (
          mode === 'direct' && (
            <Callout title={t('ai.noProgramTitle')}>
              {t('ai.noProgramBody')} <Link href={`/p/${person}/settings#ia`}>{t('ai.howToConnect')}</Link>
            </Callout>
          )
        ))}
      {effective === 'chat' && <p className="muted small">{t('ai.chatExplained')}</p>}
      {effective === 'agent' && <p className="muted small">{t('ai.agentExplained')}</p>}
      {effective !== 'direct' && !job && <p className="muted">{t('aiTask.preparing')}</p>}
      {effective === 'agent' && job && apps.length > 0 && (
        <ol className="steps">
          <li>
            <div className="stack-sm">
              <b>{t('aiTask.askConnectedApp', { names: apps.map((a) => a.name).join(' / ') })}</b>
              <div className="code">
                <code>{t('aiConnect.doTasksPhrase')}</code>
                <CopyButton
                  text={t('aiConnect.doTasksPhrase')}
                  label={t('common.copy')}
                  done={t('common.copied')}
                />
              </div>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b className="row" style={{ gap: 8 }}>
                <Loader2 className="spin" size={16} aria-hidden />
                {t('aiTask.waitingForApp')}
              </b>
              <div>
                <Button size="sm" variant="ghost" loading={busy} onClick={() => load()}>
                  {t('aiTask.loadResult')}
                </Button>
              </div>
            </div>
          </li>
        </ol>
      )}
      {effective === 'agent' && job && apps.length === 0 && (
        <ol className="steps">
          <li>
            <div>
              <b>{t('aiTask.connectAppHint')}</b>{' '}
              <Link className="small" href={`/p/${person}/settings#ia`}>
                {t('ai.howToConnect')}
              </Link>
            </div>
          </li>
          <li>
            <div>
              <b>{t('aiTask.openTheCvmakerFolder')}</b>
              <p className="muted small">{t('aiTask.inClaudeCodeCodexOrAnother')}</p>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('aiTask.pasteThisInstruction')}</b>
              <div className="code">
                <code>{job.command}</code>
                <CopyButton text={job.command} label={t('common.copy')} done={t('common.copied')} />
              </div>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('aiTask.whenItFinishesLoadTheResult')}</b>
              <div>
                <Button variant="primary" loading={busy} onClick={() => load()}>
                  {t('aiTask.loadResult')}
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
              <b>{t('aiTask.copyTheInstructions')}</b>
              <div>
                <CopyButton
                  size="md"
                  text={job.prompt}
                  label={t('aiTask.copyInstructions')}
                  done={t('common.copied2')}
                />
              </div>
            </div>
          </li>
          <li>
            <div>
              <b>{t('aiTask.pasteThemIntoChatgptClaudeOr')}</b>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('aiTask.pasteTheAnswerHere')}</b>
              <textarea
                className="input"
                aria-label={t('aiTask.chatAnswer')}
                rows={3}
                style={{ maxHeight: 180 }}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="row">
                <Button variant="primary" loading={busy} disabled={!text.trim()} onClick={() => load(text)}>
                  {t('aiTask.useAnswer')}
                </Button>
                <Button
                  variant="ghost"
                  icon={Clipboard}
                  onClick={() => run(async () => setText(await navigator.clipboard.readText()))}
                >
                  {t('common.paste')}
                </Button>
              </div>
            </div>
          </li>
        </ol>
      )}
      {error && <Callout tone="danger" title={error} />}
      <p className="muted small">{t('aiTask.theTextIncludesYourProfileData')}</p>
    </div>
  );
}

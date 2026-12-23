'use client';
import { Loader2, MessagesSquare, Plug, SendHorizontal, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { getChoice, useProviders } from './AiTask.tsx';
import { api, type T } from './api.ts';
import { Button, Callout, Empty, IconButton, useConfirm } from './kit.tsx';

type Msg = { id: string; role: 'user' | 'assistant'; text: string; at: string };

/** Formato mínimo y seguro: párrafos, listas y **negritas**. Sin HTML. */
function Rich({ text }: { text: string }) {
  const inline = (s: string) =>
    s
      .split(/(\*\*[^*]+\*\*)/g)
      .map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <b key={i}>{p.slice(2, -2)}</b>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      );
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (list) {
      const L = list.ordered ? 'ol' : 'ul';
      out.push(
        <L key={out.length} style={{ paddingLeft: 20, margin: '4px 0' }}>
          {list.items.map((x, i) => (
            <li key={i}>{inline(x)}</li>
          ))}
        </L>,
      );
      list = null;
    }
  };
  for (const line of text.split('\n')) {
    const b = /^\s*[-*•]\s+(.*)/.exec(line),
      n = /^\s*\d+[.)]\s+(.*)/.exec(line);
    if (b || n) {
      const ordered = !!n;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((b ?? n)![1]);
      continue;
    }
    flush();
    if (line.trim())
      out.push(
        <p key={out.length} style={{ margin: '4px 0' }}>
          {inline(line.replace(/^#+\s*/, ''))}
        </p>,
      );
  }
  flush();
  return <>{out}</>;
}

export function Chat({
  person,
  scope,
  t,
  starters,
  intro,
}: {
  person: string;
  scope: string;
  t: T;
  starters: string[];
  intro: string;
}) {
  const providers = useProviders(person);
  const [msgs, setMsgs] = useState<Msg[] | null>(null),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [secs, setSecs] = useState(0);
  const end = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController | null>(null);
  const [ask, confirmNode] = useConfirm();
  useEffect(() => {
    api<Msg[]>(`/${person}/chat/${scope}`).then(setMsgs, () => setMsgs([]));
  }, [person, scope]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs, busy]);
  useEffect(() => {
    if (!busy) return;
    setSecs(0);
    const h = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(h);
  }, [busy]);
  const installed = providers?.filter((p) => p.installed) ?? [],
    choice = getChoice(),
    current = installed.find((p) => p.id === choice.provider) ?? installed[0];
  const send = async (q: string) => {
    if (!q.trim() || busy || !current) return;
    setBusy(true);
    setError('');
    setText('');
    abort.current = new AbortController();
    setMsgs((m) => [...(m ?? []), { id: 'tmp', role: 'user', text: q.trim(), at: new Date().toISOString() }]);
    try {
      const r = await fetch(`/api/people/${person}/chat/${scope}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: q,
          provider: current.id,
          model: current.id === choice.provider ? choice.model : '',
        }),
        signal: abort.current.signal,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      setMsgs(j);
    } catch (e) {
      setMsgs((m) => (m ?? []).filter((x) => x.id !== 'tmp'));
      setText(q);
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    }
    setBusy(false);
  };
  if (providers !== null && !current)
    return (
      <Empty
        icon={Plug}
        title={t('Conecte una IA para conversar', 'Connect an AI to chat')}
        action={
          <Link className="btn primary" href={`/p/${person}/settings#ia`}>
            {t('Conectar IA', 'Connect AI')}
          </Link>
        }
      >
        {t(
          'El asistente usa Claude Code, Codex, Gemini, Grok u Ollama instalados en su computadora.',
          'The assistant uses Claude Code, Codex, Gemini, Grok or Ollama installed on your computer.',
        )}
      </Empty>
    );
  return (
    <div className="chat card">
      <div className="chat-head">
        <MessagesSquare size={16} aria-hidden />
        <span className="grow small muted">
          {intro}
          {current && <> · {current.name}</>}
        </span>
        {!!msgs?.length && (
          <IconButton
            size="sm"
            icon={Trash2}
            label={t('Borrar conversación', 'Clear conversation')}
            onClick={async () => {
              if (
                await ask({
                  title: t('Borrar conversación', 'Clear conversation'),
                  body: t(
                    'Se borra el historial de este chat. Sus vacantes no cambian.',
                    'This chat history is deleted. Your jobs do not change.',
                  ),
                  ok: t('Borrar', 'Clear'),
                  cancel: t('Cancelar', 'Cancel'),
                })
              ) {
                await api(`/${person}/chat/${scope}`, 'DELETE');
                setMsgs([]);
              }
            }}
          />
        )}
      </div>
      <div className="chat-log" aria-live="polite">
        {msgs === null ? (
          <p className="muted">…</p>
        ) : (
          !msgs.length && (
            <div className="stack-sm" style={{ justifyItems: 'start' }}>
              <p className="muted">
                {t('Pregunte lo que quiera. Por ejemplo:', 'Ask anything. For example:')}
              </p>
              {starters.map((s) => (
                <button
                  key={s}
                  className="btn secondary sm"
                  style={{ whiteSpace: 'normal', textAlign: 'left', height: 'auto', padding: '6px 10px' }}
                  onClick={() => send(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )
        )}
        {msgs?.map((m, i) => (
          <div key={m.id + i} className={`bubble ${m.role}`}>
            {m.role === 'assistant' ? <Rich text={m.text} /> : m.text}
          </div>
        ))}
        {busy && (
          <div className="bubble assistant row" role="status">
            <Loader2 className="spin" size={16} aria-hidden />
            {t('Pensando…', 'Thinking…')} <span className="muted small">{secs}s</span>
            <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
              {t('Detener', 'Stop')}
            </Button>
          </div>
        )}
        <div ref={end} />
      </div>
      {error && <Callout tone="danger" title={error} />}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <textarea
          className="input"
          rows={1}
          aria-label={t('Su pregunta', 'Your question')}
          placeholder={t('Escriba su pregunta… (Enter para enviar)', 'Type your question… (Enter to send)')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(text);
            }
          }}
        />
        <Button type="submit" variant="primary" icon={SendHorizontal} disabled={!text.trim() || busy}>
          {t('Enviar', 'Send')}
        </Button>
      </form>
      <p className="muted small" style={{ padding: '0 16px 12px' }}>
        {t(
          'Lee sus vacantes, postulaciones y perfil (sin datos de contacto) y solo aconseja: no cambia nada.',
          'It reads your jobs, applications and profile (no contact details) and only advises: it changes nothing.',
        )}
      </p>
      {confirmNode}
    </div>
  );
}

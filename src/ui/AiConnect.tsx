'use client';
/**
 * Connecting AI in Settings, made as simple as possible:
 *   - the AI programs found on this computer, with their logos, connected with one "Allow and connect"
 *     (after a notice about what data is shared), each one tested, in the order the person prefers;
 *   - optionally, a program per use (interviews with one, jobs with another);
 *   - chat apps (Claude, ChatGPT) and Claude Code connected over MCP with one click.
 */
import { ArrowDown, ArrowUp, ExternalLink, Plug, RefreshCw, ShieldCheck, Unplug } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { McpAppStatus, ProviderStatus } from '../core/ai-providers.ts';
import { AI_USES, type AiPrefs } from '../core/ai-routing.ts';
import { useProviders } from './AiTask.tsx';
import { useAiMode, useAiPrefs } from './ai.tsx';
import { api } from './api.ts';
import { BrandIcon } from './BrandIcon.tsx';
import { Badge, Button, Callout, CopyButton, Dialog, Fold, useToast } from './kit.tsx';
import { markAiTested } from './onboarding.tsx';
import { usePerson } from './shell.tsx';

/** Programs on this computer, local ones last (they are slower and optional). */
const PREFERRED = ['claude', 'codex', 'gemini', 'copilot', 'agy', 'grok', 'ollama', 'lmstudio'];
const LOCAL = new Set(['ollama', 'lmstudio']);
type TestState = { busy?: boolean; ok?: boolean; msg?: string };

/**
 * Before giving an AI access: what is shared, with whom, and that it can be undone. Shown when connecting
 * programs and when connecting a chat app over MCP.
 */
function ShareNotice({
  open,
  names,
  allLocal,
  app,
  onCancel,
  onAccept,
}: {
  open: boolean;
  names: string;
  allLocal: boolean;
  app?: string;
  onCancel: () => void;
  onAccept: () => void;
}) {
  const { t } = usePerson();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={t('aiConnect.noticeTitle')}
      footer={
        <>
          <Button onClick={onCancel}>{t('common.cancel')}</Button>
          <Button variant="primary" icon={ShieldCheck} onClick={onAccept}>
            {t('aiConnect.noticeAccept')}
          </Button>
        </>
      }
    >
      <div className="stack-sm">
        <p>{t('aiConnect.noticeWhat', { names })}</p>
        <p>{allLocal ? t('aiConnect.noticeLocal') : t('aiConnect.noticeWhere')}</p>
        {app && <p>{t('aiConnect.noticeApp', { name: app })}</p>}
        <p className="muted">{t('aiConnect.noticeUndo')}</p>
      </div>
    </Dialog>
  );
}

/** The AI programs of this computer: connect them all at once, order them, turn them off, test them. */
export function AiPrograms() {
  const { id, t } = usePerson();
  const [refresh, setRefresh] = useState(0),
    list = useProviders(id, refresh);
  const [prefs, save] = useAiPrefs();
  const [tests, setTests] = useState<Record<string, TestState>>({}),
    [asking, setAsking] = useState(false);
  const installed = (list ?? []).filter((p) => p.installed);
  const missing = (list ?? []).filter((p) => !p.installed);
  const rank = (p: ProviderStatus) => {
    const i = prefs.order.indexOf(p.id);
    return i >= 0 ? i : 100 + PREFERRED.indexOf(p.id);
  };
  const ordered = [...installed].sort((a, b) => rank(a) - rank(b));
  const connected = ordered.filter((p) => prefs.order.includes(p.id) && !prefs.off.includes(p.id));
  const fresh = installed.length > 0 && prefs.order.length === 0;

  const probe = async (p: ProviderStatus) => {
    setTests((x) => ({ ...x, [p.id]: { busy: true } }));
    try {
      const r = await api<{ ok: boolean; ms: number; sample: string }>(`/${id}/ai/test`, 'POST', {
        provider: p.id,
        model: prefs.models[p.id] ?? '',
      });
      if (r.ok) markAiTested(p.id);
      setTests((x) => ({
        ...x,
        [p.id]: {
          ok: r.ok,
          msg: r.ok ? t('settingsPage.worksS', { ms1000: (r.ms / 1000).toFixed(1) }) : r.sample,
        },
      }));
    } catch (e) {
      setTests((x) => ({ ...x, [p.id]: { ok: false, msg: (e as Error).message } }));
    }
  };
  /** After the notice: every program found is connected, in the suggested order, and tested. */
  const connectAll = () => {
    setAsking(false);
    const ids = ordered.map((p) => p.id);
    save({ ...prefs, order: ids, off: [] });
    for (const p of ordered) void probe(p);
  };
  const toggle = (p: ProviderStatus, on: boolean) => {
    if (on && !prefs.order.includes(p.id)) {
      save({ ...prefs, order: [...prefs.order, p.id], off: prefs.off.filter((x) => x !== p.id) });
      void probe(p);
    } else save({ ...prefs, off: on ? prefs.off.filter((x) => x !== p.id) : [...prefs.off, p.id] });
  };
  const move = (p: ProviderStatus, by: number) => {
    const ids = ordered.map((x) => x.id);
    const i = ids.indexOf(p.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    save({ ...prefs, order: ids });
  };

  if (list === null) return <p className="muted small">{t('ai.lookingForPrograms')}</p>;
  return (
    <div className="stack">
      {fresh && (
        <Callout
          title={
            installed.length === 1
              ? t('aiConnect.foundOne', { name: installed[0].name })
              : t('aiConnect.foundMany', { count: installed.length })
          }
        >
          <div className="row" style={{ gap: 8, margin: '8px 0' }}>
            {ordered.map((p) => (
              <span key={p.id} className="row" style={{ gap: 6 }}>
                <BrandIcon id={p.id} name={p.name} size={24} />
                <span className="small">{p.name}</span>
              </span>
            ))}
          </div>
          <div>
            <Button variant="primary" icon={Plug} onClick={() => setAsking(true)}>
              {t('aiConnect.allowAndConnect')}
            </Button>
          </div>
        </Callout>
      )}
      {installed.length === 0 && (
        <Callout tone="warning" title={t('ai.noProgramTitle')}>
          <p>{t('aiConnect.noProgramBody')}</p>
        </Callout>
      )}
      {installed.length > 0 && !fresh && (
        <div className="stack-sm">
          <div className="row between">
            <b>{t('aiConnect.yourPrograms')}</b>
            <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => setRefresh((r) => r + 1)}>
              {t('ai.lookAgain')}
            </Button>
          </div>
          <p className="small muted">{t('aiConnect.orderHint')}</p>
          <ol className="ai-programs">
            {ordered.map((p, i) => {
              const on = prefs.order.includes(p.id) && !prefs.off.includes(p.id);
              const test = tests[p.id];
              return (
                <li key={p.id} className={on ? '' : 'off'}>
                  <BrandIcon id={p.id} name={p.name} />
                  <div className="grow">
                    <b>{p.name}</b> <span className="small muted">· {p.vendor}</span>{' '}
                    {p.beta && <Badge tone="warning">beta</Badge>}
                    {on && i === ordered.findIndex((x) => connected.includes(x)) && (
                      <Badge tone="success">{t('aiConnect.first')}</Badge>
                    )}
                    {test?.msg && (
                      <div className="small" style={{ color: test.ok ? 'var(--success)' : 'var(--danger)' }}>
                        {test.msg}
                      </div>
                    )}
                    {test && !test.ok && !test.busy && test.msg && (
                      <CopyButton
                        text={[p.name, p.version, p.detail, navigator.userAgent, test.msg]
                          .filter(Boolean)
                          .join('\n')}
                        label={t('settingsPage.copyDetails')}
                        done={t('common.copied')}
                      />
                    )}
                  </div>
                  <Button size="sm" icon={Plug} loading={test?.busy} disabled={!on} onClick={() => probe(p)}>
                    {t('settingsPage.test')}
                  </Button>
                  <span className="row" style={{ gap: 0 }}>
                    <button
                      type="button"
                      className="btn icon ghost sm"
                      aria-label={t('aiConnect.moveUp', { name: p.name })}
                      title={t('aiConnect.moveUp', { name: p.name })}
                      disabled={i === 0}
                      onClick={() => move(p, -1)}
                    >
                      <ArrowUp aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn icon ghost sm"
                      aria-label={t('aiConnect.moveDown', { name: p.name })}
                      title={t('aiConnect.moveDown', { name: p.name })}
                      disabled={i === ordered.length - 1}
                      onClick={() => move(p, 1)}
                    >
                      <ArrowDown aria-hidden />
                    </button>
                  </span>
                  <label className="switch" title={on ? t('aiConnect.turnOff') : t('aiConnect.turnOn')}>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={t('aiConnect.useProgram', { name: p.name })}
                      checked={on}
                      onChange={(e) => toggle(p, e.target.checked)}
                    />
                    <span aria-hidden />
                  </label>
                </li>
              );
            })}
          </ol>
          {connected.length > 1 && <UsesPicker prefs={prefs} save={save} programs={connected} />}
        </div>
      )}
      {missing.length > 0 && (
        <Fold summary={t('aiConnect.otherPrograms')}>
          <div className="stack-sm">
            <div className="ai-missing">
              {missing.map((p) => (
                <a key={p.id} className="ai-missing-item" href={p.install} target="_blank" rel="noreferrer">
                  <BrandIcon id={p.id} name={p.name} size={24} />
                  <span className="grow">
                    {p.name} <span className="small muted">· {p.vendor}</span>
                  </span>
                  <ExternalLink size={14} aria-hidden />
                </a>
              ))}
            </div>
            <p className="small muted">{t('aiConnect.signInHint')}</p>
            <p className="small muted">{t('aiConnect.microsoftCopilot')}</p>
          </div>
        </Fold>
      )}
      <ShareNotice
        open={asking}
        names={ordered.map((p) => p.name).join(', ')}
        allLocal={ordered.every((p) => LOCAL.has(p.id))}
        onCancel={() => setAsking(false)}
        onAccept={connectAll}
      />
    </div>
  );
}

/** A program per use: for example interviews with one AI and jobs with another. */
function UsesPicker({
  prefs,
  save,
  programs,
}: {
  prefs: AiPrefs;
  save: (p: AiPrefs) => void;
  programs: ProviderStatus[];
}) {
  const { t } = usePerson();
  return (
    <Fold summary={t('aiConnect.perUse')}>
      <div className="stack-sm">
        <p className="small muted">{t('aiConnect.perUseHint')}</p>
        <div className="ai-uses">
          {AI_USES.map((use) => (
            <label key={use} className="row between">
              <span>{t(`aiConnect.use_${use}`)}</span>
              <select
                className="input"
                style={{ width: 'auto' }}
                value={prefs.uses[use] ?? ''}
                onChange={(e) =>
                  save({ ...prefs, uses: { ...prefs.uses, [use]: e.target.value || undefined } })
                }
              >
                <option value="">{t('aiConnect.firstAvailable')}</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
    </Fold>
  );
}

/** Chat apps and Claude Code over MCP: connect with one click, after the notice. */
export function AiApps() {
  const { id, t } = usePerson();
  const toast = useToast();
  const [, setMode] = useAiMode();
  const [apps, setApps] = useState<McpAppStatus[] | null>(null),
    [asking, setAsking] = useState<McpAppStatus | null>(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const load = () => api<McpAppStatus[]>(`/${id}/ai/apps`).then(setApps, () => setApps([]));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const act = async (app: McpAppStatus, connect: boolean) => {
    setAsking(null);
    setBusy(app.id);
    setError('');
    try {
      await api(`/${id}/ai/apps/${app.id}`, connect ? 'POST' : 'DELETE');
      toast(
        connect
          ? app.restart
            ? t('aiConnect.appConnectedRestart', { name: app.name })
            : t('aiConnect.appConnected', { name: app.name })
          : t('aiConnect.appDisconnected', { name: app.name }),
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };
  if (!apps) return null;
  const anyConnected = apps.some((a) => a.connected);
  return (
    <div className="stack-sm">
      <b>{t('aiConnect.appsTitle')}</b>
      <p className="small muted">{t('aiConnect.appsHint')}</p>
      <div className="ai-apps">
        {apps.map((app) => (
          <div key={app.id} className="ai-app">
            <BrandIcon id={app.id} name={app.name} />
            <div className="grow">
              <b>{app.name}</b> <span className="small muted">· {app.vendor}</span>
              <div className="small muted">
                {app.connected
                  ? t('aiConnect.appIsConnected')
                  : app.installed
                    ? t('aiConnect.appReady')
                    : t('aiConnect.appNotInstalled')}
              </div>
            </div>
            {app.connected ? (
              <Button
                size="sm"
                variant="ghost"
                icon={Unplug}
                loading={busy === app.id}
                onClick={() => act(app, false)}
              >
                {t('aiConnect.disconnect')}
              </Button>
            ) : app.installed ? (
              <Button size="sm" icon={Plug} loading={busy === app.id} onClick={() => setAsking(app)}>
                {t('aiConnect.connect')}
              </Button>
            ) : (
              <a className="btn ghost sm" href={app.install} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
                {t('settingsPage.install')}
              </a>
            )}
          </div>
        ))}
      </div>
      {anyConnected && (
        <Callout title={t('aiConnect.howToUseAppsTitle')}>
          <p>{t('aiConnect.howToUseApps')}</p>
          <div className="code" style={{ margin: '6px 0' }}>
            <code>{t('aiConnect.doTasksPhrase')}</code>
            <CopyButton
              text={t('aiConnect.doTasksPhrase')}
              label={t('common.copy')}
              done={t('common.copied')}
            />
          </div>
          <div>
            <Button size="sm" onClick={() => setMode('agent')}>
              {t('aiConnect.useAppsForTasks')}
            </Button>
          </div>
        </Callout>
      )}
      {error && <Callout tone="danger" title={error} />}
      <ShareNotice
        open={!!asking}
        names={asking?.name ?? ''}
        allLocal={false}
        app={asking?.name}
        onCancel={() => setAsking(null)}
        onAccept={() => asking && act(asking, true)}
      />
    </div>
  );
}

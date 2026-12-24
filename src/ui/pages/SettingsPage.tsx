'use client';
import { useEffect, useState } from 'react';
import {
  CircleOff,
  Download,
  FolderOpen,
  MessageSquare,
  Monitor,
  Moon,
  Plug,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { useProviders } from '../AiTask.tsx';
import { AiApps, AiPrograms } from '../AiConnect.tsx';
import { AiBadge, useAiMode, useAiPrefs, type AiMode } from '../ai.tsx';
import type { Config } from '../../core/schema.ts';
import { api, apiRoot } from '../api.ts';
import { ConfigFields } from '../fields.tsx';
import {
  Button,
  Callout,
  Card,
  CopyButton,
  Field,
  Fold,
  PageHeader,
  Segmented,
  useAutosave,
  useConfirm,
  useToast,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { UpdatesCard } from '../updates.tsx';

export function SettingsPage() {
  const { id, d, patch, t } = usePerson();
  const [v, set] = useState(d.config);
  const save = useAutosave(
    v,
    async (c) => {
      await api(`/${id}/config`, 'PUT', c);
      patch({ config: c });
    },
    !!v.name.trim(),
  );
  return (
    <div className="page">
      <PageHeader
        title={t('common.settings')}
        description={t('settingsPage.languagesAndMarketForThisPerson')}
      >
        <SaveState {...save} t={t} />
      </PageHeader>
      <Card>
        <ConfigFields v={v} set={(x) => set(x as Config)} t={t} />
        <p className="muted small">{t('settingsPage.cvLanguageIsUsedWhenCreating')}</p>
      </Card>
      <Card title={t('settingsPage.followUp')}>
        <Field
          label={t('settingsPage.suggestAFollowUpAfter')}
          hint={t('settingsPage.daysWithoutNewsOnAnOpen')}
        >
          <input
            className="input"
            type="number"
            min={0}
            max={60}
            style={{ maxWidth: 120 }}
            value={v.followUpDays}
            onChange={(e) => set({ ...v, followUpDays: Math.max(0, Math.min(60, +e.target.value || 0)) })}
          />
        </Field>
      </Card>
      <Appearance />
      <AiConnections />
      <DataCard />
      <UpdatesCard />
      <DeleteProfile />
    </div>
  );
}

/**
 * Deleting this profile (for example one created by mistake). Asks first, naming the person; the folder goes
 * to the data folder's trash, so it can be recovered.
 */
function DeleteProfile() {
  const { id, d, t } = usePerson();
  const [ask, confirmNode] = useConfirm();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const remove = async () => {
    const ok = await ask({
      title: t('settingsPage.deleteProfileTitle', { name: d.config.name }),
      body: t('settingsPage.deleteProfileBody'),
      ok: t('settingsPage.deleteProfile'),
      cancel: t('common.cancel'),
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      await api(`/${id}`, 'DELETE');
      // Choices remembered for this profile on this computer go too.
      for (const key of Object.keys(localStorage)) {
        if (key === `cvmaker.guide.${id}` || key.startsWith(`cvmaker.guide.${id}.`))
          localStorage.removeItem(key);
      }
      location.href = '/';
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Card title={t('settingsPage.deleteProfile')} tour="settings-delete" className="card-danger">
      <p className="muted">{t('settingsPage.deleteProfileHint')}</p>
      <div>
        <Button variant="danger" icon={Trash2} loading={busy} onClick={remove}>
          {t('settingsPage.deleteProfile')}
        </Button>
      </div>
      {error && <Callout tone="danger" title={error} />}
      {confirmNode}
    </Card>
  );
}

/**
 * AI settings in plain language. AI is optional: the person picks how (or whether) to use it.
 * Technical details (models, other programs, agents and keys) stay under "Advanced".
 */
function AiConnections() {
  const { id, t } = usePerson();
  const [mode, setMode] = useAiMode();
  const list = useProviders(id);
  const [prefs, savePrefs] = useAiPrefs();
  const installed = list?.filter((p) => p.installed) ?? [];
  const options: [AiMode, string, string, LucideIcon][] = [
    ['off', t('ai.modeOff'), t('ai.modeOffHint'), CircleOff],
    ['chat', t('ai.modeChat'), t('ai.modeChatHint'), MessageSquare],
    ['auto', t('ai.modeAuto'), t('ai.modeAutoHint'), Plug],
  ];
  return (
    <section id="ia" data-tour="settings-ai">
      <Card
        title={
          <span className="row" style={{ gap: 8 }}>
            {t('ai.settingsTitle')} <AiBadge t={t} />
          </span>
        }
      >
        <p>{t('ai.settingsIntro')}</p>
        <div className="choice-grid" role="radiogroup" aria-label={t('ai.settingsTitle')}>
          {options.map(([value, title, hint, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value || (value === 'auto' && mode === 'agent')}
              className="choice"
              onClick={() => setMode(value)}
            >
              <Icon aria-hidden />
              <b>{title}</b>
              <span className="small muted">{hint}</span>
            </button>
          ))}
        </div>

        {mode === 'chat' && <Callout title={t('ai.chatReadyTitle')}>{t('ai.chatReadyBody')}</Callout>}

        {(mode === 'auto' || mode === 'agent') && (
          <>
            <AiPrograms />
            <div className="sep" />
            <AiApps />
          </>
        )}

        {mode !== 'off' && <p className="muted small">{t('ai.privacy')}</p>}

        <Fold summary={t('ai.advanced')}>
          <div className="stack">
            <div className="stack-sm">
              <b>{t('ai.modeAgent')}</b>
              <p className="small muted">{t('ai.agentExplained')}</p>
              <div>
                <Button
                  size="sm"
                  variant={mode === 'agent' ? 'primary' : 'secondary'}
                  onClick={() => setMode('agent')}
                >
                  {mode === 'agent' ? t('ai.agentOn') : t('ai.useAgent')}
                </Button>
              </div>
            </div>
            {installed.length > 0 && (
              <div className="stack-sm">
                <b>{t('aiConnect.models')}</b>
                <div className="list">
                  {installed.map((p) => (
                    <label key={p.id} className="row between">
                      <span>{p.name}</span>
                      {p.models.length ? (
                        <select
                          className="input"
                          style={{ width: 'auto' }}
                          aria-label={`${t('settingsPage.modelFor')} ${p.name}`}
                          value={prefs.models[p.id] ?? ''}
                          onChange={(e) =>
                            savePrefs({ ...prefs, models: { ...prefs.models, [p.id]: e.target.value } })
                          }
                        >
                          <option value="">{t('settingsPage.automatic')}</option>
                          {p.models.map((m) => (
                            <option key={m}>{m}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="input"
                          style={{ maxWidth: 220 }}
                          aria-label={`${t('settingsPage.modelFor')} ${p.name}`}
                          placeholder={t('settingsPage.modelOptional')}
                          value={prefs.models[p.id] ?? ''}
                          onChange={(e) =>
                            savePrefs({ ...prefs, models: { ...prefs.models, [p.id]: e.target.value } })
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <AgentsSection />
          </div>
        </Fold>
      </Card>
    </section>
  );
}

/** Other agents can propose jobs to the inbox through MCP or the local API. Advanced. */
function AgentsSection() {
  const { id, t } = usePerson();
  const [agent, setAgent] = useState<{ token: string; mcp: string; url: string } | null>(null),
    [show, setShow] = useState(false);
  const [ask, confirmNode] = useConfirm();
  useEffect(() => {
    api<{ token: string; mcp: string; url: string }>(`/${id}/agent`).then(setAgent, () => {});
  }, [id]);
  const code = (label: string, text: string) => (
    <div className="stack-sm" style={{ gap: 4 }}>
      <span className="small muted">{label}</span>
      <div className="code">
        <code>{text}</code>
        <CopyButton text={text} label={t('common.copy')} done={t('common.copied')} />
      </div>
    </div>
  );
  return (
    <section id="agentes" className="stack-sm">
      <b>{t('common.connectAgents')}</b>
      <p className="small muted">{t('settingsPage.anAgentCanProposeJobsWhich')}</p>
      {agent && (
        <>
          {code('Claude Code', `claude mcp add cvmaker -- node "${agent.mcp}"`)}
          {code(
            t('settingsPage.codexInCodexConfigToml'),
            `[mcp_servers.cvmaker]\ncommand = "node"\nargs = ["${agent.mcp}"]`,
          )}
          {code(
            t('settingsPage.otherProgramLocalApi'),
            `curl -X POST ${agent.url} -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"title":"…","company":"…","url":"https://…","text":"…","person":"${id}"}'`,
          )}
          <div className="stack-sm" style={{ gap: 4 }}>
            <span className="small muted">{t('settingsPage.localApiKey')}</span>
            <div className="code">
              <code>{show ? agent.token : '•'.repeat(24)}</code>
              <Button size="sm" variant="ghost" onClick={() => setShow(!show)}>
                {show ? t('settingsPage.hide') : t('settingsPage.show')}
              </Button>
              <CopyButton text={agent.token} label={t('common.copy')} done={t('common.copied')} />
            </div>
          </div>
          <div>
            <Button
              size="sm"
              variant="ghost"
              icon={RefreshCw}
              onClick={async () => {
                if (
                  await ask({
                    title: t('settingsPage.changeTheKey'),
                    body: t('settingsPage.programsUsingTheCurrentKeyWill'),
                    ok: t('settingsPage.change'),
                    cancel: t('common.cancel'),
                  })
                )
                  setAgent(await api(`/${id}/agent/renew`, 'POST'));
              }}
            >
              {t('settingsPage.changeTheKey')}
            </Button>
          </div>
        </>
      )}
      <p className="small muted">
        {t('settingsPage.anAgentWithAccessToYour')} {t('settingsPage.cvmakerMustBeOpenToReceive')}
      </p>
      {confirmNode}
    </section>
  );
}

/** App theme on this computer: system, light or dark. The CV is always shown on white paper. */
function Appearance() {
  const { t } = usePerson();
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system');
  useEffect(() => {
    const v = localStorage.getItem('cvmaker.theme');
    if (v === 'light' || v === 'dark') setTheme(v);
  }, []);
  const pick = (v: 'system' | 'light' | 'dark') => {
    setTheme(v);
    if (v === 'system') {
      localStorage.removeItem('cvmaker.theme');
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem('cvmaker.theme', v);
      document.documentElement.dataset.theme = v;
    }
  };
  return (
    <Card title={t('settingsPage.appearance')}>
      <Segmented
        label={t('settingsPage.theme')}
        value={theme}
        onChange={pick}
        items={[
          ['system', t('settingsPage.system'), Monitor],
          ['light', t('settingsPage.light'), Sun],
          ['dark', t('settingsPage.dark'), Moon],
        ]}
      />
      <p className="muted small">{t('settingsPage.withSystemItFollowsYourComputer')}</p>
    </Card>
  );
}

/** Take out a copy of the current data, or bring in data from another computer. Never overwrites. */
function DataCard() {
  const { id, t } = usePerson(),
    toast = useToast();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [desk, setDesk] = useState<{ dataDir: string; openData: () => void } | null>(null);
  useEffect(() => {
    setDesk((window as unknown as { cvmaker?: { dataDir: string; openData: () => void } }).cvmaker ?? null);
  }, []);
  return (
    <Card title={t('settingsPage.yourData')} tour="settings-data">
      <p className="muted">{t('settingsPage.dataIntro')}</p>
      <div className="choice-grid">
        <a className="choice" href={`/api/data/export?person=${id}`} download>
          <Download aria-hidden />
          <b>{t('settingsPage.exportTitle')}</b>
          <span className="small muted">{t('settingsPage.exportHint')}</span>
        </a>
        <label className="choice">
          <Upload aria-hidden />
          <b>{busy ? t('settingsPage.importing') : t('settingsPage.importTitle')}</b>
          <span className="small muted">{t('settingsPage.importHint')}</span>
          <input
            type="file"
            hidden
            accept=".zip"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setBusy(true);
              setError('');
              try {
                const form = new FormData();
                form.set('file', f);
                const r = await apiRoot<{ id: string; from: string }[]>('/data/import', 'POST', form);
                toast(t('settingsPage.imported', { id: r.map((x) => x.id).join(', ') }));
              } catch (x) {
                setError((x as Error).message);
              }
              setBusy(false);
            }}
          />
        </label>
      </div>
      {error && <Callout tone="danger" title={error} />}
      {desk ? (
        <div className="row">
          <p className="grow small muted">
            {t('settingsPage.everythingIsInTheFolder')}{' '}
            <code className="mono" style={{ overflowWrap: 'anywhere' }}>
              {desk.dataDir}
            </code>
          </p>
          <Button size="sm" variant="ghost" icon={FolderOpen} onClick={() => desk.openData()}>
            {t('settingsPage.openFolder')}
          </Button>
        </div>
      ) : (
        <p className="small muted">
          {t('settingsPage.everythingIsInTheFolder')} <code className="mono">data/people/{id}</code>.{' '}
          {t('settingsPage.whenSharingTheAppDoNot')}
        </p>
      )}
    </Card>
  );
}

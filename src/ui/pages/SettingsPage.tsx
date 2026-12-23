'use client';
import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Monitor,
  Moon,
  Plug,
  RefreshCw,
  Sun,
  Upload,
  XCircle,
} from 'lucide-react';
import { useProviders } from '../AiTask.tsx';
import type { Config } from '../../lib/schema.ts';
import { api } from '../api.ts';
import { ConfigFields } from '../fields.tsx';
import {
  Badge,
  Button,
  Callout,
  Card,
  CopyButton,
  Field,
  PageHeader,
  Segmented,
  useAutosave,
  useConfirm,
  useToast,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';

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
        <CopyButton text={text} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />
      </div>
    </div>
  );
  return (
    <div className="page">
      <PageHeader
        title={t('Ajustes', 'Settings')}
        description={t('Idiomas y mercado de esta persona.', 'Languages and market for this person.')}
      >
        <SaveState {...save} t={t} />
      </PageHeader>
      <Card>
        <ConfigFields v={v} set={(x) => set(x as Config)} t={t} />
        <p className="muted small">
          {t(
            'El idioma del CV se usa al crearlo. Para otro idioma, cree un CV adaptado desde una vacante.',
            'CV language is used when creating it. For another language, create a tailored CV from a job.',
          )}
        </p>
      </Card>
      <Card title={t('Seguimiento', 'Follow-up')}>
        <Field
          label={t('Sugerir un seguimiento después de', 'Suggest a follow-up after')}
          hint={t(
            'Días sin noticias de una postulación abierta. 0 para no sugerir. Es una sugerencia, no una regla de las empresas.',
            'Days without news on an open application. 0 to turn off. It is a suggestion, not a company rule.',
          )}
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
      <section id="agentes">
        <Card title={t('Conectar agentes', 'Connect agents')}>
          <p>
            {t(
              'Un agente puede proponerle vacantes, que llegan a la Bandeja. Solo puede proponer y consultar si usted aceptó: las herramientas no leen su perfil ni postulan.',
              'An agent can propose jobs, which arrive in the Inbox. It can only propose and check whether you accepted: the tools do not read your profile or apply.',
            )}
          </p>
          {agent && (
            <>
              {code('Claude Code', `claude mcp add cvmaker -- node "${agent.mcp}"`)}
              {code(
                t('Codex (en ~/.codex/config.toml)', 'Codex (in ~/.codex/config.toml)'),
                `[mcp_servers.cvmaker]\ncommand = "node"\nargs = ["${agent.mcp}"]`,
              )}
              {code(
                t('Otro programa (API local)', 'Other program (local API)'),
                `curl -X POST ${agent.url} -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"title":"…","company":"…","url":"https://…","text":"…","person":"${id}"}'`,
              )}
              <div className="stack-sm" style={{ gap: 4 }}>
                <span className="small muted">{t('Clave para la API local', 'Local API key')}</span>
                <div className="code">
                  <code>{show ? agent.token : '•'.repeat(24)}</code>
                  <Button size="sm" variant="ghost" onClick={() => setShow(!show)}>
                    {show ? t('Ocultar', 'Hide') : t('Mostrar', 'Show')}
                  </Button>
                  <CopyButton text={agent.token} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />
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
                        title: t('Cambiar la clave', 'Change the key'),
                        body: t(
                          'Los programas que usen la clave actual dejarán de funcionar hasta que les dé la nueva. El MCP la lee solo.',
                          'Programs using the current key will stop working until you give them the new one. The MCP reads it automatically.',
                        ),
                        ok: t('Cambiar', 'Change'),
                        cancel: t('Cancelar', 'Cancel'),
                      })
                    )
                      setAgent(await api(`/${id}/agent/renew`, 'POST'));
                  }}
                >
                  {t('Cambiar la clave', 'Change the key')}
                </Button>
              </div>
            </>
          )}
          <Callout tone="warning" title={t('Esto no aísla sus datos', 'This does not isolate your data')}>
            {t(
              'Un agente que tenga acceso a su computadora o a la carpeta de CvMaker puede leer los archivos directamente. Use agentes de confianza y revise sus permisos.',
              'An agent with access to your computer or the CvMaker folder can read the files directly. Use trusted agents and review their permissions.',
            )}
          </Callout>
          <p className="muted small">
            {t(
              'CvMaker debe estar abierto para recibir propuestas.',
              'CvMaker must be open to receive proposals.',
            )}
          </p>
        </Card>
      </section>
      {confirmNode}
      <DataCard />
    </div>
  );
}

/** Programas de IA del equipo: estado, modelo y prueba. Sin claves: cada programa usa su propia sesión. */
function AiConnections() {
  const { id, t } = usePerson();
  const [refresh, setRefresh] = useState(0),
    list = useProviders(id, refresh);
  const [provider, setProvider] = useState(''),
    [models, setModels] = useState<Record<string, string>>({}),
    [test, setTest] = useState<Record<string, { busy?: boolean; ok?: boolean; msg?: string }>>({});
  useEffect(() => {
    setProvider(localStorage.getItem('cvmaker.provider') ?? '');
    setModels(
      Object.fromEntries(
        Object.keys(localStorage)
          .filter((k) => k.startsWith('cvmaker.model.'))
          .map((k) => [k.slice(14), localStorage.getItem(k) ?? '']),
      ),
    );
  }, []);
  const choose = (p: string) => {
    setProvider(p);
    localStorage.setItem('cvmaker.provider', p);
  };
  const setModel = (p: string, m: string) => {
    setModels({ ...models, [p]: m });
    localStorage.setItem(`cvmaker.model.${p}`, m);
  };
  const probe = async (p: string) => {
    setTest({ ...test, [p]: { busy: true } });
    try {
      const r = await api<{ ok: boolean; ms: number; sample: string }>(`/${id}/ai/test`, 'POST', {
        provider: p,
        model: models[p] ?? '',
      });
      setTest((x) => ({
        ...x,
        [p]: {
          ok: r.ok,
          msg: r.ok
            ? t(`Funciona (${(r.ms / 1000).toFixed(1)} s)`, `Works (${(r.ms / 1000).toFixed(1)} s)`)
            : r.sample,
        },
      }));
    } catch (e) {
      setTest((x) => ({ ...x, [p]: { ok: false, msg: (e as Error).message } }));
    }
  };
  const installed = list?.filter((p) => p.installed) ?? [];
  return (
    <section id="ia">
      <Card
        title={t('Conexión con IA', 'AI connection')}
        action={
          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => setRefresh((r) => r + 1)}>
            {t('Buscar de nuevo', 'Search again')}
          </Button>
        }
      >
        <p>
          {t(
            'CvMaker usa los programas de IA instalados en esta computadora, con la sesión que usted ya inició en cada uno. No pide ni guarda claves. Se ejecutan sin herramientas y en una carpeta vacía.',
            'CvMaker uses AI programs installed on this computer, with the session you already signed into. It never asks for or stores keys. They run without tools in an empty folder.',
          )}
        </p>
        {installed.length > 0 && (
          <Field label={t('Programa predeterminado', 'Default program')}>
            <select
              className="input"
              style={{ maxWidth: 320 }}
              value={provider || installed[0].id}
              onChange={(e) => choose(e.target.value)}
            >
              {installed.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="list">
          {(list ?? []).map((p) => (
            <div key={p.id} className="stack-sm">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                {p.installed ? (
                  <CheckCircle2 size={18} color="var(--success)" aria-hidden />
                ) : (
                  <XCircle size={18} color="var(--input)" aria-hidden />
                )}
                <div className="grow">
                  <b>{p.name}</b> <span className="muted small">· {p.vendor}</span>{' '}
                  {p.beta && <Badge tone="warning">beta</Badge>}
                  <div className="small muted">
                    {p.installed ? p.version || p.detail : t('No encontrado', 'Not found')}
                  </div>
                </div>
                {p.installed ? (
                  <Button size="sm" icon={Plug} loading={test[p.id]?.busy} onClick={() => probe(p.id)}>
                    {t('Probar', 'Test')}
                  </Button>
                ) : (
                  <a className="btn ghost sm" href={p.install} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden />
                    {t('Instalar', 'Install')}
                  </a>
                )}
              </div>
              {p.installed && (
                <div className="row" style={{ paddingLeft: 26 }}>
                  {p.models.length ? (
                    <select
                      className="input"
                      style={{ width: 'auto' }}
                      aria-label={`${t('Modelo de', 'Model for')} ${p.name}`}
                      value={models[p.id] ?? ''}
                      onChange={(e) => setModel(p.id, e.target.value)}
                    >
                      <option value="">{t('Automático', 'Automatic')}</option>
                      {p.models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input"
                      style={{ maxWidth: 260 }}
                      aria-label={`${t('Modelo de', 'Model for')} ${p.name}`}
                      placeholder={t('Modelo (opcional)', 'Model (optional)')}
                      value={models[p.id] ?? ''}
                      onChange={(e) => setModel(p.id, e.target.value)}
                    />
                  )}
                  {test[p.id]?.msg && (
                    <span
                      className="small"
                      style={{ color: test[p.id]?.ok ? 'var(--success)' : 'var(--danger)' }}
                    >
                      {test[p.id]?.msg}
                    </span>
                  )}
                </div>
              )}
              {!p.installed && (
                <p className="small muted" style={{ paddingLeft: 26 }}>
                  {p.kind === 'cli'
                    ? t(
                        `Instálelo y abra una terminal con "${p.login}" una vez para iniciar sesión.`,
                        `Install it and run "${p.login}" once in a terminal to sign in.`,
                      )
                    : t(
                        `Instálelo, descargue un modelo y déjelo abierto (${p.login}).`,
                        `Install it, download a model and keep it open (${p.login}).`,
                      )}
                </p>
              )}
            </div>
          ))}
        </div>
        <Callout tone="warning" title={t('Antes de usarlo', 'Before using it')}>
          {t(
            'Lo que envía sale de su equipo hacia ese proveedor, salvo con Ollama o LM Studio, que corren en su computadora. Cada proveedor tiene sus propias condiciones sobre el uso de su plan desde otros programas; revíselas. Las marcadas beta no se probaron con el programa real.',
            'What you send leaves your computer for that provider, except with Ollama or LM Studio, which run on your computer. Each provider has its own terms on using its plan from other programs; review them. Those marked beta were not tested with the real program.',
          )}
        </Callout>
      </Card>
    </section>
  );
}

/** Tema de la app en este equipo: sistema, claro u oscuro. El CV siempre se ve en papel blanco. */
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
    <Card title={t('Apariencia', 'Appearance')}>
      <Segmented
        label={t('Tema', 'Theme')}
        value={theme}
        onChange={pick}
        items={[
          ['system', t('Sistema', 'System'), Monitor],
          ['light', t('Claro', 'Light'), Sun],
          ['dark', t('Oscuro', 'Dark'), Moon],
        ]}
      />
      <p className="muted small">
        {t(
          'Con "Sistema" sigue la configuración de su computadora. Se guarda en este equipo para todos los perfiles. El CV siempre se muestra en papel blanco, como se imprime.',
          'With "System" it follows your computer setting. It is saved on this computer for all profiles. The CV always shows on white paper, as printed.',
        )}
      </p>
    </Card>
  );
}

/** Exportar, importar y copias automáticas: para cambiar de computadora y no perder nada. */
function DataCard() {
  const { id, t, lang } = usePerson(),
    toast = useToast();
  const [backups, setBackups] = useState<{ name: string; size: number; at: string }[]>([]),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const load = () => api<typeof backups>('/../data/backups').then(setBackups, () => {});
  useEffect(() => {
    void load();
  }, []);
  const kb = (n: number) => `${Math.max(1, Math.round(n / 1024)).toLocaleString(lang)} KB`;
  const [desk, setDesk] = useState<{ dataDir: string; openData: () => void } | null>(null);
  useEffect(() => {
    setDesk((window as unknown as { cvmaker?: { dataDir: string; openData: () => void } }).cvmaker ?? null);
  }, []);
  return (
    <Card title={t('Sus datos', 'Your data')}>
      {desk ? (
        <div className="row">
          <p className="grow">
            {t('Todo está en la carpeta', 'Everything is in the folder')}{' '}
            <code className="mono" style={{ overflowWrap: 'anywhere' }}>
              {desk.dataDir}
            </code>
          </p>
          <Button size="sm" variant="ghost" icon={FolderOpen} onClick={() => desk.openData()}>
            {t('Abrir carpeta', 'Open folder')}
          </Button>
        </div>
      ) : (
        <p>
          {t('Todo está en la carpeta', 'Everything is in the folder')}{' '}
          <code className="mono">data/people/{id}</code>.{' '}
          {t(
            'Al compartir la app, no incluya la carpeta data.',
            'When sharing the app, do not include the data folder.',
          )}
        </p>
      )}
      <div className="stack-sm">
        <h3>{t('Pasar a otra computadora', 'Move to another computer')}</h3>
        <p className="muted small">
          {t(
            'Exporte un .zip, ábralo en la otra computadora desde CvMaker → Importar. Si el perfil ya existe allá, entra como copia: nunca se pisan datos.',
            'Export a .zip and open it on the other computer with CvMaker → Import. If the profile already exists there, it comes in as a copy: data is never overwritten.',
          )}
        </p>
        <div className="row">
          <a className="btn secondary" href={`/api/data/export?person=${id}`} download>
            <Download aria-hidden />
            {t('Exportar este perfil', 'Export this profile')}
          </a>
          <a className="btn ghost" href="/api/data/export" download>
            <Download aria-hidden />
            {t('Exportar todos', 'Export all')}
          </a>
          <label className="btn ghost">
            <Upload aria-hidden />
            {busy === 'import' ? t('Importando…', 'Importing…') : t('Importar .zip', 'Import .zip')}
            <input
              type="file"
              hidden
              accept=".zip"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setBusy('import');
                setError('');
                try {
                  const form = new FormData();
                  form.set('file', f);
                  const r = await api<{ id: string; from: string }[]>('/../data/import', 'POST', form);
                  toast(
                    t(
                      `Importado: ${r.map((x) => x.id).join(', ')}`,
                      `Imported: ${r.map((x) => x.id).join(', ')}`,
                    ),
                  );
                } catch (x) {
                  setError((x as Error).message);
                }
                setBusy('');
              }}
            />
          </label>
        </div>
      </div>
      {error && <Callout tone="danger" title={error} />}
      <div className="stack-sm">
        <div className="row between">
          <h3>{t('Copias automáticas', 'Automatic backups')}</h3>
          <Button
            size="sm"
            variant="ghost"
            loading={busy === 'backup'}
            onClick={async () => {
              setBusy('backup');
              try {
                await api('/../data/backups', 'POST');
                await load();
                toast(t('Copia creada', 'Backup created'));
              } catch (x) {
                setError((x as Error).message);
              }
              setBusy('');
            }}
          >
            {t('Crear copia ahora', 'Back up now')}
          </Button>
        </div>
        <p className="muted small">
          {t(
            'Una por día mientras la app está abierta; se guardan las últimas 14 en data/backups. Para protegerse de que falle el disco, copie alguna fuera de la computadora.',
            'One per day while the app is open; the last 14 are kept in data/backups. To protect against disk failure, copy one off this computer.',
          )}
        </p>
        {backups.length ? (
          <div className="list">
            {backups.slice(0, 5).map((b) => (
              <div key={b.name} className="row">
                <span className="grow small">
                  {new Date(b.at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}{' '}
                  <span className="muted">· {kb(b.size)}</span>
                </span>
                <a className="btn ghost sm" href={`/api/data/backups/${b.name}`} download>
                  <Download aria-hidden />
                  {t('Descargar', 'Download')}
                </a>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">{t('Todavía no hay copias.', 'No backups yet.')}</p>
        )}
      </div>
    </Card>
  );
}

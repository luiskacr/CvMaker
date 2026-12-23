'use client';
import { Clipboard, ExternalLink, FileUp, Plus, Sparkles, Trash2, Upload, Wand2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Profile } from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  Dialog,
  Empty,
  Field,
  Fold,
  IconButton,
  PageHeader,
  useAutosave,
  useToast,
} from '../kit.tsx';
import { Coach, StoriesCard } from '../growth.tsx';
import { SaveState, sourceName, usePerson } from '../shell.tsx';

const nid = () => `n-${crypto.randomUUID().slice(0, 8)}`;
type Import = {
  profile: Profile;
  conflicts: string[];
  questions: string[];
  diff: { added: string[]; removed: string[] };
};

export function ProfilePage() {
  const { id, d, patch, t } = usePerson();
  const [coaching, setCoaching] = useState<{ id: string; title: string } | null>(null);
  const [p, setP] = useState(d.profile),
    [importing, setImporting] = useState(false),
    [questions, setQuestions] = useState<string[]>([]),
    [ver, setVer] = useState(0);
  const save = useAutosave(p, async (v) =>
    patch({ ...(await api<{ issues: typeof d.issues }>(`/${id}/profile`, 'PUT', v)), profile: v }),
  );
  const empty = !p.experience.length && !p.education.length && !p.contact.name;
  return (
    <div className="page">
      <PageHeader
        title={t('Perfil', 'Profile')}
        description={t(
          'Su información completa. El CV y las vacantes salen de aquí.',
          'Your full information. Your CV and job matches come from here.',
        )}
      >
        <SaveState {...save} t={t} />
        <Button icon={Upload} variant={empty ? 'secondary' : 'primary'} onClick={() => setImporting(true)}>
          {t('Importar', 'Import')}
        </Button>
      </PageHeader>
      {empty ? (
        <Empty
          icon={FileUp}
          title={t('Empiece con su CV o LinkedIn', 'Start with your CV or LinkedIn')}
          action={
            <Button variant="primary" icon={Upload} onClick={() => setImporting(true)}>
              {t('Importar', 'Import')}
            </Button>
          }
        >
          {t(
            'La IA lo organiza y usted lo revisa. También puede llenarlo a mano abajo.',
            'AI organizes it and you review it. You can also fill it in by hand below.',
          )}
        </Empty>
      ) : (
        (d.issues.length > 0 || questions.length > 0) && (
          <Callout
            tone={d.issues.some((i) => i.level === 'error') ? 'danger' : 'warning'}
            title={t('Por revisar', 'To review')}
          >
            <ul style={{ paddingLeft: 18 }}>
              {d.issues.map((i) => (
                <li key={i.es}>{t(i.es, i.en)}</li>
              ))}
              {questions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </Callout>
        )
      )}
      <Form key={ver} p={p} set={setP} t={t} onCoach={setCoaching} />
      <StoriesCard />
      {coaching && (
        <Coach
          open
          onClose={() => setCoaching(null)}
          exp={coaching.id}
          title={coaching.title}
          t={t}
          onAdd={(text) =>
            setP((cur) => ({
              ...cur,
              experience: cur.experience.map((x) =>
                x.id === coaching.id ? { ...x, bullets: [...x.bullets, { id: nid(), text }] } : x,
              ),
            }))
          }
        />
      )}
      <ImportDialog
        open={importing}
        onClose={() => setImporting(false)}
        onDone={(r) => {
          setP(r.profile);
          setVer((v) => v + 1);
          setQuestions([...r.conflicts, ...r.questions]);
          setImporting(false);
        }}
      />
    </div>
  );
}

function ImportDialog({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (r: Import) => void;
}) {
  const { id, d, patch, t, lang } = usePerson(),
    toast = useToast();
  const [text, setText] = useState(''),
    [over, setOver] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [imp, setImp] = useState<Import | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const add = async (f?: File, kind = 'linkedin') => {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.set('kind', kind);
      if (f) form.set('file', f);
      else form.set('text', text);
      patch(await api(`/${id}/source`, 'POST', form));
      setText('');
      toast(t('Fuente agregada', 'Source added'));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const apply = async () => {
    setBusy(true);
    try {
      patch(await api(`/${id}/profile`, 'PUT', { ...imp!.profile, replace: true }));
      onDone(imp!);
      setImp(null);
      toast(t('Perfil actualizado', 'Profile updated'));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const list = (title: string, v: string[], tone: string) =>
    !!v.length && (
      <div className="stack-sm">
        <h3>
          {title} <Badge tone={tone}>{v.length}</Badge>
        </h3>
        <ul style={{ paddingLeft: 18, maxHeight: 160, overflow: 'auto' }}>
          {v.map((x, i) => (
            <li key={i} className="small">
              {x}
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <Dialog
      wide
      open={open}
      onClose={onClose}
      title={t('Importar información', 'Import information')}
      description={t(
        'Agregue una o varias fuentes. La IA las junta con lo que ya tiene y usted revisa antes de guardar.',
        'Add one or more sources. AI merges them with what you have and you review before saving.',
      )}
    >
      {imp ? (
        <div className="stack">
          <Callout tone="info" title={t('Revise antes de guardar', 'Review before saving')}>
            {t(
              'Se guarda una copia del perfil actual en history.',
              'A copy of the current profile is kept in history.',
            )}
          </Callout>
          {list(t('Se contradicen', 'Conflicts'), imp.conflicts, 'warning')}
          {list(t('Se agrega', 'Added'), imp.diff.added, 'success')}
          {list(t('Se quita o cambia', 'Removed or changed'), imp.diff.removed, 'danger')}
          {list(t('Preguntas para mejorarlo', 'Questions to improve it'), imp.questions, 'info')}
          <div className="row">
            <Button variant="primary" loading={busy} onClick={apply}>
              {t('Guardar perfil', 'Save profile')}
            </Button>
            <Button onClick={() => setImp(null)}>{t('Descartar', 'Discard')}</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
            <div
              className={`drop ${over ? 'on' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => file.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') file.current?.click();
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                const f = e.dataTransfer.files[0];
                if (f) void add(f, 'cv');
              }}
            >
              <FileUp aria-hidden />
              <b>{t('Suelte su CV aquí', 'Drop your CV here')}</b>
              <span className="muted small">
                {t('PDF, Word o el ZIP de datos de LinkedIn', 'PDF, Word or the LinkedIn data ZIP')}
              </span>
              <input
                ref={file}
                type="file"
                hidden
                accept=".pdf,.docx,.txt,.md,.csv,.zip"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void add(f, 'cv');
                  e.target.value = '';
                }}
              />
            </div>
            <div className="card stack-sm" style={{ padding: 16 }}>
              <b>{t('Copiar su perfil de LinkedIn', 'Copy your LinkedIn profile')}</b>
              <p className="muted small">
                {t(
                  'Abra su perfil, expanda "Ver más", seleccione todo',
                  'Open your profile, expand "See more", select all',
                )}{' '}
                (<span className="kbd">⌘/Ctrl</span> <span className="kbd">A</span>){' '}
                {t('y copie', 'and copy')} (<span className="kbd">⌘/Ctrl</span> <span className="kbd">C</span>
                ).
              </p>
              <div className="row">
                <a
                  className="btn secondary sm"
                  href="https://www.linkedin.com/in/me/"
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink aria-hidden />
                  {t('Abrir LinkedIn', 'Open LinkedIn')}
                </a>
                <Button
                  size="sm"
                  icon={Clipboard}
                  onClick={async () => setText(await navigator.clipboard.readText())}
                >
                  {t('Pegar', 'Paste')}
                </Button>
              </div>
            </div>
          </div>
          {text && (
            <div className="stack-sm">
              <textarea
                className="input"
                aria-label={t('Texto copiado', 'Copied text')}
                rows={4}
                style={{ maxHeight: 220 }}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="row">
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={text.trim().length < 30}
                  onClick={() => add(undefined, 'linkedin')}
                >
                  {t('Agregar como LinkedIn', 'Add as LinkedIn')}
                </Button>
                <Button disabled={busy || text.trim().length < 30} onClick={() => add(undefined, 'cv')}>
                  {t('Agregar como CV', 'Add as CV')}
                </Button>
                <Button variant="ghost" onClick={() => setText('')}>
                  {t('Borrar', 'Clear')}
                </Button>
              </div>
            </div>
          )}
          {error && <Callout tone="danger" title={error} />}
          {!!d.sources.length && (
            <div className="stack-sm">
              <h3>{t('Fuentes', 'Sources')}</h3>
              <div className="list">
                {d.sources.map((s) => (
                  <div key={s} className="row">
                    <span className="grow">{sourceName(s, t, lang)}</span>
                    <IconButton
                      size="sm"
                      icon={X}
                      label={t('Quitar fuente', 'Remove source')}
                      onClick={async () => patch(await api(`/${id}/source/delete`, 'POST', { name: s }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {!!d.sources.length && (
            <AiTask<Import>
              path={`/${id}`}
              task="import"
              t={t}
              icon={Wand2}
              label={t('Organizar con IA', 'Organize with AI')}
              onResult={setImp}
            />
          )}
        </>
      )}
    </Dialog>
  );
}

type Item = { id: string; bullets?: { id: string; text: string }[] } & Record<string, unknown>;
function Form({
  p,
  set,
  t,
  onCoach,
}: {
  p: Profile;
  set: (p: Profile) => void;
  t: T;
  onCoach: (x: { id: string; title: string }) => void;
}) {
  const input = (label: string, value: string, on: (v: string) => void, area = false, hint?: string) => (
    <Field label={label} hint={hint}>
      {area ? (
        <textarea className="input" rows={2} value={value} onChange={(e) => on(e.target.value)} />
      ) : (
        <input className="input" value={value} onChange={(e) => on(e.target.value)} />
      )}
    </Field>
  );
  const contact = (k: 'name' | 'email' | 'phone' | 'location', label: string) =>
    input(label, p.contact[k], (v) => set({ ...p, contact: { ...p.contact, [k]: v } }));
  const dates: [string, string][] = [
    ['start', t('Inicio', 'Start')],
    ['end', t('Fin', 'End')],
  ];
  const list = (
    key: 'experience' | 'education' | 'projects' | 'skills' | 'certifications' | 'languages',
    title: string,
    fields: [string, string][],
    head: (x: Item) => [string, string],
    withBullets = false,
  ) => {
    const items = p[key] as unknown as Item[],
      save = (v: Item[]) => set({ ...p, [key]: v } as Profile);
    const edit = (i: number, v: Partial<Item>) =>
      save(items.map((x, j) => (j === i ? ({ ...x, ...v } as Item) : x)));
    const add = () =>
      save([
        ...items,
        {
          id: nid(),
          ...Object.fromEntries(fields.map(([k]) => [k, ''])),
          ...(withBullets ? { bullets: [{ id: nid(), text: '' }] } : {}),
        },
      ]);
    return (
      <Card
        title={title}
        action={
          <Button size="sm" variant="ghost" icon={Plus} onClick={add}>
            {t('Agregar', 'Add')}
          </Button>
        }
      >
        {!items.length && <p className="muted">{t('Nada todavía.', 'Nothing yet.')}</p>}
        {items.map((x, i) => {
          const [a, b] = head(x);
          return (
            <Fold
              key={x.id || i}
              open={!a}
              summary={
                <>
                  <span className="grow">
                    <b>{a || t('Sin título', 'Untitled')}</b>
                    {b && <span className="muted"> · {b}</span>}
                  </span>
                  {withBullets && <Badge>{x.bullets?.filter((y) => y.text.trim()).length ?? 0}</Badge>}
                </>
              }
            >
              <div className="grid">
                {fields.map(([k, l]) => (
                  <div key={k}>
                    {input(
                      l,
                      String(x[k] ?? ''),
                      (v) => edit(i, { [k]: v }),
                      false,
                      k === 'start'
                        ? t('AAAA-MM', 'YYYY-MM')
                        : k === 'end'
                          ? t('Vacío si sigue', 'Empty if current')
                          : undefined,
                    )}
                  </div>
                ))}
              </div>
              {withBullets && (
                <div className="stack-sm">
                  <span className="small" style={{ fontWeight: 500 }}>
                    {t('Logros y tareas', 'Achievements and tasks')}
                  </span>
                  {x.bullets?.map((y, j) => (
                    <div className="row" key={y.id || j} style={{ alignItems: 'start' }}>
                      <textarea
                        className="input grow"
                        style={{ minHeight: 38 }}
                        aria-label={`${t('Logro', 'Achievement')} ${j + 1}`}
                        rows={1}
                        value={y.text}
                        onChange={(e) =>
                          edit(i, {
                            bullets: x.bullets!.map((z, k) => (k === j ? { ...z, text: e.target.value } : z)),
                          })
                        }
                      />
                      <IconButton
                        icon={X}
                        size="sm"
                        label={t('Quitar logro', 'Remove achievement')}
                        onClick={() => edit(i, { bullets: x.bullets!.filter((_, k) => k !== j) })}
                      />
                    </div>
                  ))}
                  <div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Plus}
                      onClick={() => edit(i, { bullets: [...(x.bullets ?? []), { id: nid(), text: '' }] })}
                    >
                      {t('Agregar logro', 'Add achievement')}
                    </Button>
                  </div>
                </div>
              )}
              <div className="row">
                {key === 'experience' && x.id && (
                  <Button
                    size="sm"
                    icon={Sparkles}
                    onClick={() => onCoach({ id: x.id, title: String(x.title || x.company || '') })}
                  >
                    {t('Mejorar logros con IA', 'Improve achievements with AI')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => save(items.filter((_, j) => j !== i))}
                >
                  {t('Quitar', 'Remove')}
                </Button>
              </div>
            </Fold>
          );
        })}
      </Card>
    );
  };
  const span = (x: Item) =>
    [x.start, x.end || (x.start ? t('actual', 'current') : '')].filter(Boolean).join(' – ');
  return (
    <>
      <Card title={t('Datos principales', 'Main details')}>
        <div className="grid">
          {contact('name', t('Nombre', 'Name'))}
          {contact('email', t('Correo', 'Email'))}
          {contact('phone', t('Teléfono', 'Phone'))}
          {contact('location', t('Ciudad y país', 'City and country'))}
        </div>
        {input(
          t('Enlaces', 'Links'),
          p.contact.links.join('\n'),
          (v) => set({ ...p, contact: { ...p.contact, links: v.split('\n') } }),
          true,
          t('Uno por línea: LinkedIn, portafolio, GitHub.', 'One per line: LinkedIn, portfolio, GitHub.'),
        )}
        {input(
          t('Titular profesional', 'Headline'),
          p.headline,
          (v) => set({ ...p, headline: v }),
          false,
          t('Ejemplo: Ingeniero de software senior', 'Example: Senior software engineer'),
        )}
        {input(t('Resumen', 'Summary'), p.summary, (v) => set({ ...p, summary: v }), true)}
      </Card>
      {list(
        'experience',
        t('Experiencia', 'Experience'),
        [
          ['title', t('Cargo', 'Title')],
          ['company', t('Empresa', 'Company')],
          ['location', t('Lugar', 'Location')],
          ...dates,
        ],
        (x) => [String(x.title ?? ''), [x.company, span(x)].filter(Boolean).join(' · ')],
        true,
      )}
      {list(
        'education',
        t('Educación', 'Education'),
        [
          ['degree', t('Título', 'Degree')],
          ['school', t('Institución', 'School')],
          ['location', t('Lugar', 'Location')],
          ...dates,
        ],
        (x) => [String(x.degree ?? ''), [x.school, span(x)].filter(Boolean).join(' · ')],
        true,
      )}
      {list(
        'projects',
        t('Proyectos', 'Projects'),
        [['name', t('Nombre', 'Name')], ['role', t('Rol', 'Role')], ...dates],
        (x) => [String(x.name ?? ''), String(x.role ?? '')],
        true,
      )}
      {list(
        'skills',
        t('Habilidades', 'Skills'),
        [
          ['label', t('Grupo', 'Group')],
          ['text', t('Detalle', 'Details')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
      {list(
        'certifications',
        t('Certificaciones', 'Certifications'),
        [
          ['label', t('Nombre', 'Name')],
          ['text', t('Emisor y año', 'Issuer and year')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
      {list(
        'languages',
        t('Idiomas', 'Languages'),
        [
          ['label', t('Idioma', 'Language')],
          ['text', t('Nivel', 'Level')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
    </>
  );
}

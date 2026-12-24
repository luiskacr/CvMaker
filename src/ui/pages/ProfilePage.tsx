'use client';
import {
  Check,
  Clipboard,
  IdCard,
  FileUp,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAiMode } from '../ai.tsx';
import { useRef, useState } from 'react';
import type { Profile } from '../../core/schema.ts';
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
import { SaveState, usePerson } from '../shell.tsx';
import { sourceName, say } from '../format.ts';

const nid = () => `n-${crypto.randomUUID().slice(0, 8)}`;
type Import = {
  profile: Profile;
  conflicts: string[];
  questions: string[];
  diff: { added: string[]; removed: string[] };
};

export function ProfilePage() {
  const { id, d, patch, t } = usePerson();
  const [aiMode] = useAiMode();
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
      <PageHeader title={t('common.profile')} description={t('profilePage.yourFullInformationYourCvAnd')}>
        <SaveState {...save} t={t} />
        {aiMode !== 'off' && !empty && (
          <Button icon={Upload} onClick={() => setImporting(true)} data-tour="profile-import">
            {t('profilePage.importWithAi')}
          </Button>
        )}
      </PageHeader>
      {empty ? (
        <Empty
          icon={FileUp}
          title={t('profilePage.startWithYourCvOrLinkedin')}
          action={
            <div className="row" style={{ justifyContent: 'center' }} data-tour="profile-import">
              <Button
                variant="primary"
                icon={PencilLine}
                onClick={() => {
                  document.getElementById('main-details')?.scrollIntoView({ behavior: 'smooth' });
                  document
                    .querySelector<HTMLInputElement>('#main-details input')
                    ?.focus({ preventScroll: true });
                }}
              >
                {t('profilePage.writeByHand')}
              </Button>
              {aiMode !== 'off' && (
                <Button icon={Upload} onClick={() => setImporting(true)}>
                  {t('profilePage.importWithAi')}
                </Button>
              )}
            </div>
          }
        >
          {aiMode === 'off' ? t('profilePage.startHintNoAi') : t('profilePage.startHint')}
        </Empty>
      ) : (
        (d.issues.length > 0 || questions.length > 0) && (
          <Callout
            tone={d.issues.some((i) => i.level === 'error') ? 'danger' : 'warning'}
            title={t('profilePage.toReview')}
          >
            <ul style={{ paddingLeft: 18 }}>
              {d.issues.map((i) => (
                <li key={JSON.stringify(i)}>{say(t, i)}</li>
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
    [over, setOver] = useState<'' | 'cv' | 'linkedin'>(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [imp, setImp] = useState<Import | null>(null);
  const file = useRef<HTMLInputElement>(null),
    kindRef = useRef<'cv' | 'linkedin'>('cv');
  const pick = (kind: 'cv' | 'linkedin') => {
    kindRef.current = kind;
    file.current?.click();
  };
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
      toast(t('profilePage.sourceAdded'));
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
      toast(t('profilePage.profileUpdated'));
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
      title={t('profilePage.importInformation')}
      description={t('profilePage.addOneOrMoreSourcesAi')}
    >
      {imp ? (
        <div className="stack">
          <Callout tone="info" title={t('profilePage.reviewBeforeSaving')}>
            {t('profilePage.aCopyOfTheCurrentProfile')}
          </Callout>
          {list(t('profilePage.conflicts'), imp.conflicts, 'warning')}
          {list(t('profilePage.added'), imp.diff.added, 'success')}
          {list(t('profilePage.removedOrChanged'), imp.diff.removed, 'danger')}
          {list(t('profilePage.questionsToImproveIt'), imp.questions, 'info')}
          <div className="row">
            <Button variant="primary" loading={busy} onClick={apply}>
              {t('profilePage.saveProfile')}
            </Button>
            <Button onClick={() => setImp(null)}>{t('common.discard')}</Button>
          </div>
        </div>
      ) : (
        <>
          <h3 className="import-step">
            <span className="guide-mark" aria-hidden>
              {d.sources.length ? <Check /> : 1}
            </span>
            {t('profilePage.stepAddSource')}
          </h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
            <div
              className={`drop ${over === 'cv' ? 'on' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => pick('cv')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') pick('cv');
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOver('cv');
              }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => {
                e.preventDefault();
                setOver('');
                const f = e.dataTransfer.files[0];
                if (f) void add(f, 'cv');
              }}
            >
              <FileUp aria-hidden />
              <b>{t('profilePage.yourCv')}</b>
              <span className="muted small">{t('profilePage.yourCvHint')}</span>
            </div>
            <div
              className={`drop ${over === 'linkedin' ? 'on' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => pick('linkedin')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') pick('linkedin');
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setOver('linkedin');
              }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => {
                e.preventDefault();
                setOver('');
                const f = e.dataTransfer.files[0];
                if (f) void add(f, 'linkedin');
              }}
            >
              <IdCard aria-hidden />
              <b>{t('profilePage.yourLinkedin')}</b>
              <ol className="small muted linkedin-steps">
                <li>
                  {t('profilePage.linkedinStep1')}{' '}
                  <a
                    href="https://www.linkedin.com/in/me/"
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t('profilePage.openLinkedin')}
                  </a>
                </li>
                <li>{t('profilePage.linkedinStep2')}</li>
                <li>{t('profilePage.linkedinStep3')}</li>
              </ol>
            </div>
            <input
              ref={file}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.md,.csv,.zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void add(f, kindRef.current);
                e.target.value = '';
              }}
            />
          </div>
          <Fold summary={t('profilePage.pasteInstead')}>
            <div className="stack-sm">
              <p className="small muted">{t('profilePage.pasteInsteadHint')}</p>
              <textarea
                className="input"
                aria-label={t('profilePage.copiedText')}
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
                  onClick={() => add(undefined, /linkedin/i.test(text) ? 'linkedin' : 'cv')}
                >
                  {t('common.add')}
                </Button>
                <Button
                  variant="ghost"
                  icon={Clipboard}
                  onClick={async () => setText(await navigator.clipboard.readText())}
                >
                  {t('common.paste')}
                </Button>
              </div>
            </div>
          </Fold>
          {error && <Callout tone="danger" title={error} />}
          {!!d.sources.length && (
            <div className="stack-sm">
              <h3>{t('profilePage.addedSources')}</h3>
              <div className="list">
                {d.sources.map((s) => (
                  <div key={s} className="row">
                    <span className="grow">{sourceName(s, t, lang)}</span>
                    <IconButton
                      size="sm"
                      icon={X}
                      label={t('profilePage.removeSource')}
                      onClick={async () => patch(await api(`/${id}/source/delete`, 'POST', { name: s }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          <h3 className="import-step">
            <span className="guide-mark" aria-hidden>
              2
            </span>
            {t('profilePage.stepOrganize')}
          </h3>
          {!d.sources.length ? (
            <p className="small muted">{t('profilePage.stepOrganizeWaiting')}</p>
          ) : (
            <AiTask<Import>
              path={`/${id}`}
              task="import"
              t={t}
              icon={Wand2}
              label={t('profilePage.organizeWithAi')}
              onResult={setImp}
            />
          )}
          <p className="small muted">{t('profilePage.stepReview')}</p>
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
  const [aiMode] = useAiMode();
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
    ['start', t('profilePage.start')],
    ['end', t('profilePage.end')],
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
            {t('common.add')}
          </Button>
        }
      >
        {!items.length && <p className="muted">{t('common.nothingYet')}</p>}
        {items.map((x, i) => {
          const [a, b] = head(x);
          return (
            <Fold
              key={x.id || i}
              open={!a}
              summary={
                <>
                  <span className="grow">
                    <b>{a || t('common.untitled')}</b>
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
                        ? t('profilePage.yyyyMm')
                        : k === 'end'
                          ? t('profilePage.emptyIfCurrent')
                          : undefined,
                    )}
                  </div>
                ))}
              </div>
              {withBullets && (
                <div className="stack-sm">
                  <span className="small" style={{ fontWeight: 500 }}>
                    {t('profilePage.achievementsAndTasks')}
                  </span>
                  {x.bullets?.map((y, j) => (
                    <div className="row" key={y.id || j} style={{ alignItems: 'start' }}>
                      <textarea
                        className="input grow"
                        style={{ minHeight: 38 }}
                        aria-label={`${t('profilePage.achievement')} ${j + 1}`}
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
                        label={t('profilePage.removeAchievement')}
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
                      {t('profilePage.addAchievement')}
                    </Button>
                  </div>
                </div>
              )}
              <div className="row">
                {key === 'experience' && x.id && aiMode !== 'off' && (
                  <Button
                    size="sm"
                    icon={Sparkles}
                    onClick={() => onCoach({ id: x.id, title: String(x.title || x.company || '') })}
                  >
                    {t('profilePage.improveAchievementsWithAi')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => save(items.filter((_, j) => j !== i))}
                >
                  {t('common.remove')}
                </Button>
              </div>
            </Fold>
          );
        })}
      </Card>
    );
  };
  const span = (x: Item) =>
    [x.start, x.end || (x.start ? t('common.current') : '')].filter(Boolean).join(' – ');
  return (
    <>
      <section id="main-details" style={{ scrollMarginTop: 16 }}>
        <Card title={t('profilePage.mainDetails')}>
          <div className="grid">
            {contact('name', t('common.name'))}
            {contact('email', t('common.email'))}
            {contact('phone', t('profilePage.phone'))}
            {contact('location', t('profilePage.cityAndCountry'))}
          </div>
          {input(
            t('profilePage.links'),
            p.contact.links.join('\n'),
            (v) => set({ ...p, contact: { ...p.contact, links: v.split('\n') } }),
            true,
            t('profilePage.onePerLineLinkedinPortfolioGithub'),
          )}
          {input(
            t('profilePage.headline'),
            p.headline,
            (v) => set({ ...p, headline: v }),
            false,
            t('profilePage.exampleSeniorSoftwareEngineer'),
          )}
          {input(t('profilePage.summary'), p.summary, (v) => set({ ...p, summary: v }), true)}
        </Card>
      </section>
      {list(
        'experience',
        t('common.experience'),
        [
          ['title', t('profilePage.title')],
          ['company', t('common.company')],
          ['location', t('profilePage.location')],
          ...dates,
        ],
        (x) => [String(x.title ?? ''), [x.company, span(x)].filter(Boolean).join(' · ')],
        true,
      )}
      {list(
        'education',
        t('profilePage.education'),
        [
          ['degree', t('profilePage.degree')],
          ['school', t('profilePage.school')],
          ['location', t('profilePage.location')],
          ...dates,
        ],
        (x) => [String(x.degree ?? ''), [x.school, span(x)].filter(Boolean).join(' · ')],
        true,
      )}
      {list(
        'projects',
        t('profilePage.projects'),
        [['name', t('common.name')], ['role', t('common.role2')], ...dates],
        (x) => [String(x.name ?? ''), String(x.role ?? '')],
        true,
      )}
      {list(
        'skills',
        t('profilePage.skills'),
        [
          ['label', t('profilePage.group')],
          ['text', t('profilePage.details')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
      {list(
        'certifications',
        t('profilePage.certifications'),
        [
          ['label', t('common.name')],
          ['text', t('profilePage.issuerAndYear')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
      {list(
        'languages',
        t('profilePage.languages'),
        [
          ['label', t('common.language')],
          ['text', t('common.level')],
        ],
        (x) => [String(x.label ?? ''), String(x.text ?? '')],
      )}
    </>
  );
}

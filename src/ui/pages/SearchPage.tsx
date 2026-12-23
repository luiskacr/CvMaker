'use client';
import {
  Building2,
  Check,
  Eye,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MARKETS, marketOf, siteSearch } from '../../lib/markets.ts';
import { SIGNALS, type Company, type CompanyResult, type SavedSearch } from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  Empty,
  Field,
  Fold,
  IconButton,
  PageHeader,
  Tabs,
  useAutosave,
  useConfirm,
  useToast,
} from '../kit.tsx';
import { companySlug, fmtDate, SaveState, usePerson } from '../shell.tsx';

type Tab = 'sites' | 'searches' | 'companies';
export function SearchPage() {
  const { t } = usePerson(),
    params = useSearchParams(),
    router = useRouter(),
    path = usePathname();
  const q = params.get('tab'),
    tab: Tab = q === 'searches' || q === 'companies' ? q : 'sites';
  return (
    <div className="page">
      <PageHeader
        title={t('Buscar', 'Search')}
        description={t(
          'Dónde buscar en cada país, sus búsquedas guardadas y las empresas que vigila cada día.',
          'Where to search in each country, your saved searches and the companies checked daily.',
        )}
      />
      <Tabs
        label={t('Secciones de búsqueda', 'Search sections')}
        value={tab}
        onChange={(k) => router.replace(k === 'sites' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['sites', t('Dónde buscar', 'Where to search'), Globe],
          ['searches', t('Búsquedas guardadas', 'Saved searches'), Search],
          ['companies', t('Empresas', 'Companies'), Building2],
        ]}
      />
      {tab === 'sites' ? (
        <Sites />
      ) : tab === 'searches' ? (
        <Searches />
      ) : (
        <Companies focus={params.get('c') ?? ''} />
      )}
    </div>
  );
}

function useSearches() {
  const { id } = usePerson();
  const [list, setList] = useState<SavedSearch[] | null>(null);
  useEffect(() => {
    api<SavedSearch[]>(`/${id}/searches`).then(setList, () => setList([]));
  }, [id]);
  return [list, setList] as const;
}

const kindLabel = (k: string, t: T) =>
  ({
    general: t('General', 'General'),
    tech: t('Tecnología', 'Tech'),
    remote: t('Remoto', 'Remote'),
    gov: t('Gobierno', 'Government'),
    startup: 'Startups',
    multinational: t('Multinacionales', 'Multinationals'),
  })[k] ?? k;

function Sites() {
  const { d, t } = usePerson(),
    [searches] = useSearches();
  const [ids, setIds] = useState<string[]>(d.config.markets),
    [q, setQ] = useState('');
  useEffect(() => {
    if (!q)
      setQ(searches?.[0]?.keywords.split(',')[0]?.trim() || d.goals.targets[0]?.split(',')[0]?.trim() || '');
  }, [searches, d.goals.targets, q]);
  return (
    <>
      <Card>
        <div className="grid">
          <Field
            label={t('Qué busca', 'What you are looking for')}
            hint={t(
              'Los botones abren la búsqueda en cada sitio con estas palabras.',
              'Buttons open the search on each site with these words.',
            )}
          >
            <input
              className="input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Engineering Manager"
            />
          </Field>
          {!!searches?.length && (
            <Field label={t('Usar una búsqueda guardada', 'Use a saved search')}>
              <select
                className="input"
                onChange={(e) => {
                  const s = searches.find((x) => x.id === e.target.value);
                  if (s) {
                    setQ(s.keywords.split(',')[0].trim());
                    if (s.markets.length) setIds(s.markets);
                  }
                }}
              >
                <option value="">—</option>
                {searches.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <div className="chips">
          {MARKETS.map((m) => (
            <button
              key={m.id}
              className={`btn sm ${ids.includes(m.id) ? 'primary' : 'secondary'}`}
              aria-pressed={ids.includes(m.id)}
              onClick={() => setIds(ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id])}
            >
              {t(m.es, m.en)}
            </button>
          ))}
        </div>
      </Card>
      {ids.map((mid) => {
        const m = marketOf(mid);
        return (
          <Card key={mid} title={t(m.es, m.en)}>
            <div className="list">
              {m.sites.map((s) => (
                <div key={s.name + s.url} className="row" style={{ alignItems: 'start' }}>
                  <div className="grow stack-sm" style={{ gap: 2 }}>
                    <span className="row" style={{ gap: 6 }}>
                      <b>{s.name}</b>
                      <Badge>{kindLabel(s.kind, t)}</Badge>
                      {!s.verified && <Badge tone="warning">{t('sin verificar', 'unverified')}</Badge>}
                    </span>
                    <span className="small muted">{t(s.noteEs, s.noteEn)}</span>
                  </div>
                  <div className="row">
                    {q.trim() && (
                      <a
                        className="btn secondary sm"
                        target="_blank"
                        rel="noreferrer"
                        href={siteSearch(s, q.trim(), m)}
                      >
                        <Search aria-hidden />
                        {t('Buscar', 'Search')}
                      </a>
                    )}
                    <a className="btn ghost sm" target="_blank" rel="noreferrer" href={s.url}>
                      <ExternalLink aria-hidden />
                      {t('Abrir', 'Open')}
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <p className="small muted">
              {t(
                'Cuando encuentre una vacante, cópiela o pegue su enlace en Vacantes → Agregar. En LinkedIn, Indeed y Glassdoor copie el texto: esos sitios no permiten que otros programas los lean.',
                'When you find a job, paste its link or text in Jobs → Add. On LinkedIn, Indeed and Glassdoor copy the text: those sites do not allow other programs to read them.',
              )}
            </p>
          </Card>
        );
      })}
      <p className="muted small">
        {t(
          'Lista investigada el 9 de diciembre de 2026 a partir de guías públicas; las marcadas "sin verificar" son conocidas pero no se confirmaron. Además de estos sitios, revise las páginas de empleo de las empresas que le interesan (pestaña Empresas).',
          'List researched on December 9, 2026 from public guides; those marked "unverified" are known but were not confirmed. Besides these sites, check the career pages of companies you like (Companies tab).',
        )}
      </p>
    </>
  );
}

function Searches() {
  const { id, d, t } = usePerson(),
    [list, setList] = useSearches();
  const save = useAutosave(
    list,
    (v) => (v ? api(`/${id}/searches`, 'PUT', v) : Promise.resolve()),
    list !== null,
  );
  const edit = (i: number, v: Partial<SavedSearch>) =>
    setList((l) => l!.map((x, j) => (j === i ? { ...x, ...v } : x)));
  if (list === null) return null;
  return (
    <Card
      title={t('Búsquedas guardadas', 'Saved searches')}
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
                  id: Math.random().toString(36).slice(2, 10),
                  name: d.goals.targets[0] || t('Nueva búsqueda', 'New search'),
                  keywords: d.goals.targets.join(', '),
                  markets: d.config.markets,
                  remote: false,
                  notes: '',
                },
              ])
            }
          >
            {t('Agregar', 'Add')}
          </Button>
        </div>
      }
    >
      <p className="muted">
        {t(
          'Sus palabras filtran lo que el monitor de empresas le manda a la Bandeja (si la empresa no tiene palabras propias) y le arman las búsquedas en los sitios de cada país.',
          'Its words filter what the company monitor sends to your Inbox (when the company has no own words) and build searches on each country site.',
        )}
      </p>
      {!list.length && <p className="muted">{t('Todavía no hay búsquedas.', 'No searches yet.')}</p>}
      {list.map((s, i) => (
        <div key={s.id} className="card stack-sm" style={{ padding: 14 }}>
          <div className="grid">
            <Field label={t('Nombre', 'Name')}>
              <input className="input" value={s.name} onChange={(e) => edit(i, { name: e.target.value })} />
            </Field>
            <Field
              label={t('Palabras clave', 'Keywords')}
              hint={t(
                'Separadas por comas. Basta con que una aparezca en el título.',
                'Comma-separated. One match in the title is enough.',
              )}
            >
              <input
                className="input"
                value={s.keywords}
                onChange={(e) => edit(i, { keywords: e.target.value })}
                placeholder="Engineering Manager, Tech Lead, Arquitecto"
              />
            </Field>
          </div>
          <div className="chips">
            {MARKETS.map((m) => (
              <button
                key={m.id}
                className={`btn sm ${s.markets.includes(m.id) ? 'primary' : 'secondary'}`}
                aria-pressed={s.markets.includes(m.id)}
                onClick={() =>
                  edit(i, {
                    markets: s.markets.includes(m.id)
                      ? s.markets.filter((x) => x !== m.id)
                      : [...s.markets, m.id],
                  })
                }
              >
                {t(m.es, m.en)}
              </button>
            ))}
          </div>
          <div className="row">
            <Link className="btn secondary sm" href={`/p/${id}/search`}>
              <Search aria-hidden />
              {t('Buscar en los sitios', 'Search the sites')}
            </Link>
            <span className="grow" />
            <IconButton
              size="sm"
              icon={Trash2}
              variant="danger"
              label={t('Quitar búsqueda', 'Remove search')}
              onClick={() => setList(list.filter((_, j) => j !== i))}
            />
          </div>
        </div>
      ))}
    </Card>
  );
}

const signalLabel = (k: string, t: T) =>
  ({
    payment: t(
      'Piden pagar algo (curso, equipo, trámite)',
      'They ask you to pay (course, equipment, paperwork)',
    ),
    freemail: t(
      'Escriben desde un correo gratuito, no del dominio de la empresa',
      'They write from a free email, not the company domain',
    ),
    noInterview: t('Ofrecen el puesto sin entrevista', 'They offer the job without an interview'),
    unrealPay: t('Salario muy por encima de lo normal', 'Pay far above normal'),
    urgency: t('Presionan para decidir ya', 'They pressure you to decide now'),
    earlyData: t(
      'Piden cédula, cuenta bancaria o documentos antes de una oferta formal',
      'They ask for ID, bank account or documents before a formal offer',
    ),
    noWebsite: t('No tiene sitio web ni presencia verificable', 'No website or verifiable presence'),
    vague: t('La vacante es vaga o no dice qué hará', 'The job is vague about what you will do'),
  })[k] ?? k;

function Companies({ focus }: { focus: string }) {
  const { id, t, lang, companies, reloadCompanies, jobs } = usePerson(),
    toast = useToast();
  const [name, setName] = useState(''),
    [url, setUrl] = useState('');
  const known = new Set(Object.keys(companies)),
    fromJobs = [
      ...new Set((jobs ?? []).map((j) => j.company).filter((c) => c && !known.has(companySlug(c)))),
    ];
  const add = async (n: string, careersUrl = '') => {
    const slug = companySlug(n);
    if (!slug) return;
    await api(`/${id}/companies/${slug}`, 'PUT', { name: n, careersUrl, watch: !!careersUrl });
    reloadCompanies();
    setName('');
    setUrl('');
    toast(t('Empresa agregada', 'Company added'));
  };
  const list = Object.entries(companies).sort(
    ([, a], [, b]) => Number(b.watch) - Number(a.watch) || a.name.localeCompare(b.name),
  );
  return (
    <>
      <Card title={t('Agregar empresa', 'Add company')}>
        <div className="grid">
          <Field label={t('Nombre', 'Name')}>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Walmart"
            />
          </Field>
          <Field
            label={t('Página de empleos (opcional)', 'Careers page (optional)')}
            hint={t(
              'Si la pone, se revisa cada día y lo nuevo llega a la Bandeja.',
              'If set, it is checked daily and new jobs go to your Inbox.',
            )}
          >
            <input
              className="input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://careers.smartrecruiters.com/WalmartInc/walmart-technology"
            />
          </Field>
        </div>
        <div className="row">
          <Button
            variant="primary"
            icon={Plus}
            disabled={!name.trim()}
            onClick={() => add(name.trim(), url.trim())}
          >
            {t('Agregar', 'Add')}
          </Button>
          {fromJobs.length > 0 && (
            <span className="small muted">{t('De sus vacantes:', 'From your jobs:')}</span>
          )}
          {fromJobs.slice(0, 6).map((c) => (
            <Button key={c} size="sm" variant="ghost" icon={Plus} onClick={() => add(c)}>
              {c}
            </Button>
          ))}
        </div>
        <p className="small muted">
          {t(
            'Lectura directa para SmartRecruiters, Greenhouse, Lever y Ashby. Para otras páginas se buscan enlaces que parezcan vacantes (detección simple). LinkedIn no se revisa.',
            'Direct reading for SmartRecruiters, Greenhouse, Lever and Ashby. Other pages are scanned for job-like links (simple detection). LinkedIn is not checked.',
          )}
        </p>
      </Card>
      {!list.length ? (
        <Empty icon={Building2} title={t('Sin empresas todavía', 'No companies yet')}>
          {t(
            'Agregue las empresas donde quiere trabajar para vigilar sus vacantes y llevar notas.',
            'Add companies you want to work for to watch their jobs and keep notes.',
          )}
        </Empty>
      ) : (
        <div className="stack-sm">
          {list.map(([slug, c]) => (
            <CompanyCard key={slug} slug={slug} c={c} open={focus === slug} t={t} lang={lang} />
          ))}
        </div>
      )}
    </>
  );
}

function CompanyCard({
  slug,
  c,
  open,
  t,
  lang,
}: {
  slug: string;
  c: Company;
  open: boolean;
  t: T;
  lang: string;
}) {
  const { id, reloadCompanies, reloadInbox, jobs } = usePerson(),
    toast = useToast(),
    [ask, confirmNode] = useConfirm();
  const [v, setV] = useState(c),
    [busy, setBusy] = useState(false),
    [review, setReview] = useState<CompanyResult | null>(null);
  const save = useAutosave(v, async (x) => {
    await api(`/${id}/companies/${slug}`, 'PUT', x);
    reloadCompanies();
  });
  const related = (jobs ?? []).filter((j) => companySlug(j.company) === slug);
  const check = async () => {
    setBusy(true);
    try {
      const r = await api<{ found: number; matched: number; proposed: number; error?: string }>(
        `/${id}/companies/${slug}/check`,
        'POST',
      );
      if (r.error) toast(r.error, 'danger');
      else
        toast(
          t(
            `${r.found} vacantes · ${r.matched} coinciden · ${r.proposed} nuevas a la Bandeja`,
            `${r.found} jobs · ${r.matched} match · ${r.proposed} new to Inbox`,
          ),
        );
      reloadCompanies();
      reloadInbox();
    } catch (e) {
      toast((e as Error).message, 'danger');
    }
    setBusy(false);
  };
  return (
    <Fold
      open={open}
      summary={
        <>
          <span className="grow">
            <b>{c.name}</b>
            {c.rating > 0 && <span className="muted small"> · {'★'.repeat(c.rating)}</span>}
            {related.length > 0 && (
              <span className="muted small">
                {' '}
                · {related.length} {t('vacante(s)', 'job(s)')}
              </span>
            )}
          </span>
          {c.watch && c.careersUrl && (
            <Badge tone="primary" icon={Eye}>
              {t('Vigilada', 'Watched')}
            </Badge>
          )}
          {c.signals.length > 0 && (
            <Badge tone="danger" icon={ShieldAlert}>
              {c.signals.length}
            </Badge>
          )}
          {c.waitUntil && (
            <Badge tone="warning">
              {t('Espera hasta', 'Wait until')} {fmtDate(c.waitUntil, lang)}
            </Badge>
          )}
        </>
      }
    >
      <div className="row between">
        <SaveState {...save} t={t} />
        <IconButton
          size="sm"
          icon={Trash2}
          variant="danger"
          label={t('Quitar empresa', 'Remove company')}
          onClick={async () => {
            if (
              await ask({
                title: t('Quitar empresa', 'Remove company'),
                body: t(
                  'Se borra la ficha (notas y vigilancia). Sus vacantes no cambian.',
                  'The sheet (notes and watching) is deleted. Your jobs do not change.',
                ),
                ok: t('Quitar', 'Remove'),
                cancel: t('Cancelar', 'Cancel'),
              })
            ) {
              await api(`/${id}/companies/${slug}`, 'DELETE');
              reloadCompanies();
            }
          }}
        />
      </div>
      <div className="grid">
        <Field label={t('Sitio web', 'Website')}>
          <input
            className="input"
            value={v.website}
            onChange={(e) => setV({ ...v, website: e.target.value })}
            placeholder="https://"
          />
        </Field>
        <Field label={t('Página de empleos', 'Careers page')}>
          <input
            className="input"
            value={v.careersUrl}
            onChange={(e) => setV({ ...v, careersUrl: e.target.value })}
            placeholder="https://"
          />
        </Field>
      </div>
      <div className="row" style={{ alignItems: 'end' }}>
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={v.watch}
            disabled={!v.careersUrl}
            onChange={(e) => setV({ ...v, watch: e.target.checked })}
          />
          {t('Revisar cada día y mandar lo nuevo a la Bandeja', 'Check daily and send new jobs to the Inbox')}
        </label>
        <div className="grow" style={{ minWidth: 220 }}>
          <Field
            label={t('Solo puestos con estas palabras (opcional)', 'Only jobs with these words (optional)')}
          >
            <input
              className="input"
              value={v.keywords}
              onChange={(e) => setV({ ...v, keywords: e.target.value })}
              placeholder={t('vacío = usar sus búsquedas guardadas', 'empty = use your saved searches')}
            />
          </Field>
        </div>
        <Button icon={RefreshCw} loading={busy} disabled={!v.careersUrl} onClick={check}>
          {t('Revisar ahora', 'Check now')}
        </Button>
      </div>
      {c.lastChecked && (
        <p className="small muted">
          {t('Última revisión', 'Last check')}:{' '}
          {new Date(c.lastChecked).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
          {c.lastCount} {t('vacantes', 'jobs')}
          {c.lastError && <span style={{ color: 'var(--danger)' }}> · {c.lastError}</span>}
        </p>
      )}
      <div className="stack-sm">
        <span className="small" style={{ fontWeight: 500 }}>
          {t('Su calificación', 'Your rating')}
        </span>
        <div className="row" role="radiogroup" aria-label={t('Calificación', 'Rating')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={v.rating === n}
              aria-label={`${n}`}
              className="btn ghost sm icon"
              onClick={() => setV({ ...v, rating: v.rating === n ? 0 : n })}
            >
              <Star
                aria-hidden
                fill={n <= v.rating ? 'var(--warning)' : 'none'}
                color={n <= v.rating ? 'var(--warning)' : 'var(--fg-muted)'}
              />
            </button>
          ))}
          <span className="small muted">{t('Solo para usted', 'Just for you')}</span>
        </div>
      </div>
      <Field
        label={t('Notas', 'Notes')}
        hint={t(
          'Lo que sabe: cultura, salarios que escuchó, personas que conoce, su experiencia si trabajó allí.',
          'What you know: culture, salaries you heard, people you know, your experience if you worked there.',
        )}
      >
        <textarea
          className="input"
          rows={3}
          value={v.notes}
          onChange={(e) => setV({ ...v, notes: e.target.value })}
        />
      </Field>
      <div className="stack-sm">
        <span className="small" style={{ fontWeight: 500 }}>
          {t('Señales de alerta que notó', 'Warning signs you noticed')}
        </span>
        {SIGNALS.map((s) => (
          <label key={s} className="row small" style={{ cursor: 'pointer', flexWrap: 'nowrap' }}>
            <input
              type="checkbox"
              checked={v.signals.includes(s)}
              onChange={(e) =>
                setV({
                  ...v,
                  signals: e.target.checked ? [...v.signals, s] : v.signals.filter((x) => x !== s),
                })
              }
            />
            {signalLabel(s, t)}
          </label>
        ))}
      </div>
      <AiTask<CompanyResult>
        path={`/${id}`}
        task="company"
        t={t}
        variant="secondary"
        icon={ShieldAlert}
        label={t('Revisar la empresa con IA', 'Review the company with AI')}
        refine={!!review}
        before={() => api(`/${id}/companies/${slug}`, 'PUT', v)}
        body={() => ({ company: slug })}
        onResult={setReview}
      />
      {review && (
        <div className="stack-sm">
          <p>{review.summary}</p>
          {review.signals.map((s, i) => (
            <Callout
              key={i}
              tone={s.level === 'high' ? 'danger' : s.level === 'medium' ? 'warning' : 'info'}
              title={s.text}
            />
          ))}
          {!!review.verify.length && (
            <div>
              <h3>{t('Cómo verificar', 'How to verify')}</h3>
              <ul style={{ paddingLeft: 18 }}>
                {review.verify.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {!!review.questions.length && (
            <div>
              <h3>{t('Preguntas para la empresa', 'Questions for the company')}</h3>
              <ul style={{ paddingLeft: 18 }}>
                {review.questions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {related.length > 0 && (
        <div className="stack-sm">
          <span className="small" style={{ fontWeight: 500 }}>
            {t('Sus vacantes en esta empresa', 'Your jobs at this company')}
          </span>
          {related.map((j) => (
            <Link key={j.id} href={`/p/${id}/jobs/${j.id}`} className="small">
              <Check size={12} aria-hidden /> {j.title}
            </Link>
          ))}
        </div>
      )}
      {confirmNode}
    </Fold>
  );
}

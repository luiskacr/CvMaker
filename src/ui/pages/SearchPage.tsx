'use client';
import {
  Building2,
  Check,
  Eye,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { localized, marketName, siteSearchUrl, type Market, type MarketEntry } from '../../core/markets.ts';
import { SIGNALS, type Company, type CompanyResult, type SavedSearch } from '../../core/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api, apiRoot, type T } from '../api.ts';
import { useMarkets } from '../markets.ts';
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
  Tabs,
  useAutosave,
  useConfirm,
  useToast,
} from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { companySlug, currencyOptions, fmtDate } from '../format.ts';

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
      <PageHeader title={t('common.search')} description={t('searchPage.whereToSearchInEachCountry')} />
      <Tabs
        label={t('searchPage.searchSections')}
        value={tab}
        onChange={(k) => router.replace(k === 'sites' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['sites', t('searchPage.whereToSearch'), Globe],
          ['searches', t('searchPage.savedSearches'), Search],
          ['companies', t('searchPage.companies'), Building2],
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
    general: t('searchPage.general'),
    tech: t('searchPage.tech'),
    remote: t('common.remote'),
    gov: t('searchPage.government'),
    startup: 'Startups',
    multinational: t('searchPage.multinationals'),
  })[k] ?? k;

function Sites() {
  const { d, t, lang } = usePerson(),
    [searches] = useSearches(),
    { markets, byId } = useMarkets(),
    [addingMarket, setAddingMarket] = useState(false);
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
            label={t('searchPage.whatYouAreLookingFor')}
            hint={t('searchPage.buttonsOpenTheSearchOnEach')}
          >
            <input
              className="input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Engineering Manager"
            />
          </Field>
          {!!searches?.length && (
            <Field label={t('searchPage.useASavedSearch')}>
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
          {(markets ?? []).map((m) => (
            <button
              key={m.id}
              className={`btn sm ${ids.includes(m.id) ? 'primary' : 'secondary'}`}
              aria-pressed={ids.includes(m.id)}
              onClick={() => setIds(ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id])}
            >
              {marketName(m, lang)}
            </button>
          ))}
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setAddingMarket(true)}>
            {t('searchPage.addMarket')}
          </Button>
        </div>
      </Card>
      <MarketDialog
        open={addingMarket}
        onClose={() => setAddingMarket(false)}
        onSaved={(id) => {
          setAddingMarket(false);
          setIds([...ids, id]);
        }}
      />
      {ids.map((mid) => {
        const m = byId(mid);
        return m ? <MarketCard key={mid} market={m} query={q.trim()} /> : null;
      })}
    </>
  );
}

/** One market: its job sites, a form to add another, and (for changed markets) a way back to the original. */
function MarketCard({ market: m, query }: { market: MarketEntry; query: string }) {
  const { t, lang } = usePerson(),
    { reload } = useMarkets(),
    toast = useToast(),
    [ask, confirmNode] = useConfirm();
  const [site, setSite] = useState({ name: '', url: '', note: '' }),
    [adding, setAdding] = useState(false),
    [busy, setBusy] = useState(false);
  const save = async (next: Market) => {
    setBusy(true);
    try {
      await apiRoot(`/markets/${m.id}`, 'PUT', next);
      await reload();
      return true;
    } catch (e) {
      toast((e as Error).message, 'danger');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const addSite = async () => {
    const url = /^https?:\/\//.test(site.url) ? site.url : `https://${site.url}`;
    const ok = await save({
      ...m,
      sites: [
        ...m.sites,
        { name: site.name.trim(), url, kind: 'general', note: site.note.trim(), searchUrl: '' },
      ],
    });
    if (ok) {
      setSite({ name: '', url: '', note: '' });
      setAdding(false);
    }
  };
  const removeSite = (i: number) => save({ ...m, sites: m.sites.filter((_, j) => j !== i) });
  const restore = async () => {
    const ok = await ask({
      title: t('searchPage.restoreMarketTitle'),
      body: t('searchPage.restoreMarketBody', { name: marketName(m, lang) }),
      ok: t('searchPage.restore'),
      cancel: t('common.cancel'),
    });
    if (!ok) return;
    await apiRoot(`/markets/${m.id}`, 'DELETE');
    await reload();
  };
  return (
    <Card
      title={marketName(m, lang)}
      action={
        m.custom && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={restore}>
            {t('searchPage.restoreOrDelete')}
          </Button>
        )
      }
    >
      {confirmNode}
      <div className="list">
        {m.sites.map((s, i) => (
          <div key={s.name + s.url} className="row" style={{ alignItems: 'start' }}>
            <div className="grow stack-sm" style={{ gap: 2 }}>
              <span className="row" style={{ gap: 6 }}>
                <b>{s.name}</b>
                <Badge>{kindLabel(s.kind, t)}</Badge>
              </span>
              {localized(s.note, lang) && <span className="small muted">{localized(s.note, lang)}</span>}
            </div>
            <div className="row">
              {query && (
                <a
                  className="btn secondary sm"
                  target="_blank"
                  rel="noreferrer"
                  href={siteSearchUrl(s, query, m)}
                >
                  <Search aria-hidden />
                  {t('common.search')}
                </a>
              )}
              <a className="btn ghost sm" target="_blank" rel="noreferrer" href={s.url}>
                <ExternalLink aria-hidden />
                {t('searchPage.open')}
              </a>
              <IconButton
                size="sm"
                icon={Trash2}
                label={t('searchPage.removeSite')}
                disabled={busy}
                onClick={() => void removeSite(i)}
              />
            </div>
          </div>
        ))}
        {!m.sites.length && <p className="muted small">{t('searchPage.noSitesYet')}</p>}
      </div>
      {adding ? (
        <form
          className="card flat stack-sm"
          style={{ padding: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void addSite();
          }}
        >
          <div className="grid">
            <Field label={t('common.name')}>
              <input
                className="input"
                value={site.name}
                onChange={(e) => setSite({ ...site, name: e.target.value })}
              />
            </Field>
            <Field label={t('common.link')}>
              <input
                className="input"
                value={site.url}
                placeholder="https://"
                onChange={(e) => setSite({ ...site, url: e.target.value })}
              />
            </Field>
          </div>
          <Field label={t('searchPage.siteNote')}>
            <input
              className="input"
              value={site.note}
              onChange={(e) => setSite({ ...site, note: e.target.value })}
            />
          </Field>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={!site.name.trim() || !site.url.trim()}
            >
              {t('searchPage.addSite')}
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => setAdding(true)}>
            {t('searchPage.addSite')}
          </Button>
        </div>
      )}
      <p className="small muted">{t('searchPage.whenYouFindAJobPaste')}</p>
    </Card>
  );
}

/** Adds a country or region of the person's own. It is stored in the data folder and can be edited later. */
function MarketDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { t, lang } = usePerson(),
    { markets, reload } = useMarkets(),
    toast = useToast();
  const empty = { name: '', place: '', country: '', currency: 'USD', paper: 'A4' as Market['paper'] };
  const [v, setV] = useState(empty),
    [busy, setBusy] = useState(false);
  const save = async () => {
    const base = companySlug(v.name) || 'market';
    let id = base;
    for (let n = 2; markets?.some((m) => m.id === id); n++) id = `${base}-${n}`;
    setBusy(true);
    try {
      await apiRoot(`/markets/${id}`, 'PUT', {
        id,
        name: { [lang]: v.name.trim() },
        place: v.place.trim() || v.name.trim(),
        country: v.country.trim().toUpperCase(),
        currency: v.currency,
        paper: v.paper,
        cvTemplate: v.paper === 'A4' ? 'europe' : 'harvard',
        sites: [],
      });
      await reload();
      setV(empty);
      onSaved(id);
    } catch (e) {
      toast((e as Error).message, 'danger');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('searchPage.addMarket')}
      description={t('searchPage.addMarketHint')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" loading={busy} disabled={!v.name.trim()} onClick={() => void save()}>
            {t('common.add')}
          </Button>
        </>
      }
    >
      <div className="stack">
        <Field label={t('common.name')} hint={t('searchPage.marketNameHint')}>
          <input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <div className="grid">
          <Field label={t('searchPage.searchPlace')} hint={t('searchPage.searchPlaceHint')}>
            <input
              className="input"
              value={v.place}
              onChange={(e) => setV({ ...v, place: e.target.value })}
            />
          </Field>
          <Field label={t('searchPage.countryCode')} hint={t('searchPage.countryCodeHint')}>
            <input
              className="input"
              maxLength={2}
              value={v.country}
              onChange={(e) => setV({ ...v, country: e.target.value.replace(/[^a-z]/gi, '') })}
            />
          </Field>
        </div>
        <div className="grid">
          <Field label={t('common.currency')}>
            <select
              className="input"
              value={v.currency}
              onChange={(e) => setV({ ...v, currency: e.target.value })}
            >
              {currencyOptions(lang, [v.currency]).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('searchPage.paperSize')}>
            <select
              className="input"
              value={v.paper}
              onChange={(e) => setV({ ...v, paper: e.target.value as Market['paper'] })}
            >
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
            </select>
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

function Searches() {
  const { id, d, t, lang } = usePerson(),
    [list, setList] = useSearches(),
    { markets } = useMarkets();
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
      title={t('searchPage.savedSearches')}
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
                  name: d.goals.targets[0] || t('searchPage.newSearch'),
                  keywords: d.goals.targets.join(', '),
                  markets: d.config.markets,
                  remote: false,
                  notes: '',
                },
              ])
            }
          >
            {t('common.add')}
          </Button>
        </div>
      }
    >
      <p className="muted">{t('searchPage.itsWordsFilterWhatTheCompany')}</p>
      {!list.length && <p className="muted">{t('searchPage.noSearchesYet')}</p>}
      {list.map((s, i) => (
        <div key={s.id} className="card stack-sm" style={{ padding: 14 }}>
          <div className="grid">
            <Field label={t('common.name')}>
              <input className="input" value={s.name} onChange={(e) => edit(i, { name: e.target.value })} />
            </Field>
            <Field label={t('common.keywords')} hint={t('searchPage.commaSeparatedOneMatchInThe')}>
              <input
                className="input"
                value={s.keywords}
                onChange={(e) => edit(i, { keywords: e.target.value })}
                placeholder="Engineering Manager, Tech Lead, Arquitecto"
              />
            </Field>
          </div>
          <div className="chips">
            {(markets ?? []).map((m) => (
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
                {marketName(m, lang)}
              </button>
            ))}
          </div>
          <div className="row">
            <Link className="btn secondary sm" href={`/p/${id}/search`}>
              <Search aria-hidden />
              {t('searchPage.searchTheSites')}
            </Link>
            <span className="grow" />
            <IconButton
              size="sm"
              icon={Trash2}
              variant="danger"
              label={t('searchPage.removeSearch')}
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
    payment: t('searchPage.theyAskYouToPayCourse'),
    freemail: t('searchPage.theyWriteFromAFreeEmail'),
    noInterview: t('searchPage.theyOfferTheJobWithoutAn'),
    unrealPay: t('searchPage.payFarAboveNormal'),
    urgency: t('searchPage.theyPressureYouToDecideNow'),
    earlyData: t('searchPage.theyAskForIdBankAccount'),
    noWebsite: t('searchPage.noWebsiteOrVerifiablePresence'),
    vague: t('searchPage.theJobIsVagueAboutWhat'),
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
    toast(t('searchPage.companyAdded'));
  };
  const list = Object.entries(companies).sort(
    ([, a], [, b]) => Number(b.watch) - Number(a.watch) || a.name.localeCompare(b.name),
  );
  return (
    <>
      <Card title={t('searchPage.addCompany')}>
        <div className="grid">
          <Field label={t('common.name')}>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Walmart"
            />
          </Field>
          <Field label={t('searchPage.careersPageOptional')} hint={t('searchPage.ifSetItIsCheckedDaily')}>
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
            {t('common.add')}
          </Button>
          {fromJobs.length > 0 && <span className="small muted">{t('searchPage.fromYourJobs')}</span>}
          {fromJobs.slice(0, 6).map((c) => (
            <Button key={c} size="sm" variant="ghost" icon={Plus} onClick={() => add(c)}>
              {c}
            </Button>
          ))}
        </div>
        <p className="small muted">{t('searchPage.directReadingForSmartrecruitersGreenhouseLever')}</p>
      </Card>
      {!list.length ? (
        <Empty icon={Building2} title={t('searchPage.noCompaniesYet')}>
          {t('searchPage.addCompaniesYouWantToWork')}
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
          t('searchPage.jobsMatchNewToInbox', { found: r.found, matched: r.matched, proposed: r.proposed }),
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
                · {related.length} {t('searchPage.jobS')}
              </span>
            )}
          </span>
          {c.watch && c.careersUrl && (
            <Badge tone="primary" icon={Eye}>
              {t('searchPage.watched')}
            </Badge>
          )}
          {c.signals.length > 0 && (
            <Badge tone="danger" icon={ShieldAlert}>
              {c.signals.length}
            </Badge>
          )}
          {c.waitUntil && (
            <Badge tone="warning">
              {t('searchPage.waitUntil')} {fmtDate(c.waitUntil, lang)}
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
          label={t('searchPage.removeCompany')}
          onClick={async () => {
            if (
              await ask({
                title: t('searchPage.removeCompany'),
                body: t('searchPage.theSheetNotesAndWatchingIs'),
                ok: t('common.remove'),
                cancel: t('common.cancel'),
              })
            ) {
              await api(`/${id}/companies/${slug}`, 'DELETE');
              reloadCompanies();
            }
          }}
        />
      </div>
      <div className="grid">
        <Field label={t('searchPage.website')}>
          <input
            className="input"
            value={v.website}
            onChange={(e) => setV({ ...v, website: e.target.value })}
            placeholder="https://"
          />
        </Field>
        <Field label={t('searchPage.careersPage')}>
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
          {t('searchPage.checkDailyAndSendNewJobs')}
        </label>
        <div className="grow" style={{ minWidth: 220 }}>
          <Field label={t('searchPage.onlyJobsWithTheseWordsOptional')}>
            <input
              className="input"
              value={v.keywords}
              onChange={(e) => setV({ ...v, keywords: e.target.value })}
              placeholder={t('searchPage.emptyUseYourSavedSearches')}
            />
          </Field>
        </div>
        <Button icon={RefreshCw} loading={busy} disabled={!v.careersUrl} onClick={check}>
          {t('searchPage.checkNow')}
        </Button>
      </div>
      {c.lastChecked && (
        <p className="small muted">
          {t('searchPage.lastCheck')}:{' '}
          {new Date(c.lastChecked).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
          {c.lastCount} {t('searchPage.jobs')}
          {c.lastError && <span style={{ color: 'var(--danger)' }}> · {c.lastError}</span>}
        </p>
      )}
      <div className="stack-sm">
        <span className="small" style={{ fontWeight: 500 }}>
          {t('searchPage.yourRating')}
        </span>
        <div className="row" role="radiogroup" aria-label={t('searchPage.rating')}>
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
          <span className="small muted">{t('searchPage.justForYou')}</span>
        </div>
      </div>
      <Field label={t('common.notes')} hint={t('searchPage.whatYouKnowCultureSalariesYou')}>
        <textarea
          className="input"
          rows={3}
          value={v.notes}
          onChange={(e) => setV({ ...v, notes: e.target.value })}
        />
      </Field>
      <div className="stack-sm">
        <span className="small" style={{ fontWeight: 500 }}>
          {t('searchPage.warningSignsYouNoticed')}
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
        label={t('searchPage.reviewTheCompanyWithAi')}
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
              <h3>{t('searchPage.howToVerify')}</h3>
              <ul style={{ paddingLeft: 18 }}>
                {review.verify.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {!!review.questions.length && (
            <div>
              <h3>{t('searchPage.questionsForTheCompany')}</h3>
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
            {t('searchPage.yourJobsAtThisCompany')}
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

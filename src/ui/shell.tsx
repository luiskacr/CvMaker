'use client';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  FileText,
  Home,
  Inbox,
  LifeBuoy,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  CareerResult,
  Company,
  Config,
  Cv,
  ExploreResult,
  Goals,
  Issue,
  LinkedinResult,
  PatternsResult,
  Profile,
  Salary,
  SalaryResult,
  Stage,
  Suggestion,
} from '../core/schema.ts';
import { DEFAULT_LANG, translator } from '../core/i18n.ts';
import { api, setApiLanguage, type T } from './api.ts';
import { initials } from './format.ts';
import { ProgressWatcher } from './onboarding.tsx';
import { APP_VERSION, isBeta } from '../core/version.ts';
import { FirstRunTour, ShowMe } from './tour.tsx';
import { UpdateBanner } from './updates.tsx';
import { Logo } from './Logo.tsx';
import { Callout, IconButton, Skeleton, Toasts } from './kit.tsx';

const SIDEBAR = 'cvmaker.sidebar';
export type Linkedin = Omit<LinkedinResult, 'suggestions'> & {
  suggestions: (LinkedinResult['suggestions'][number] & Pick<Suggestion, 'warnings'>)[];
  done?: string[];
};
export type Data = {
  config: Config;
  profile: Profile;
  goals: Goals;
  cv: Cv | null;
  issues: Issue[];
  sources: string[];
  career: CareerResult | null;
  linkedin: Linkedin | null;
  salary: Salary;
  salaryAdvice: (SalaryResult & { warnings: string[] }) | null;
  explore: ExploreResult | null;
  linkedinSource: string;
  patterns: PatternsResult | null;
};
export type JobRow = {
  id: string;
  title: string;
  company: string;
  url: string;
  created: string;
  decision: 'apply' | 'referral' | 'skip' | null;
  hasCv: boolean;
  count: Record<'meets' | 'partial' | 'missing' | 'unknown', number>;
  stage: Stage;
  step: string;
  next: { text: string; date: string };
  appliedAt: string;
  lastAt: string;
  closed: string;
};
type Ctx = {
  id: string;
  d: Data;
  patch: (v: Partial<Data>) => void;
  t: T;
  jobs: JobRow[] | null;
  reloadJobs: () => void;
  lang: string;
  companies: Record<string, Company>;
  reloadCompanies: () => void;
  inboxNew: number;
  reloadInbox: () => void;
  /** Fetches the person's data again (after changes made through other endpoints). */
  reloadPerson: () => void;
};
const C = createContext<Ctx | null>(null);
export const usePerson = () => useContext(C)!;

export function Shell({ id, children }: { id: string; children: ReactNode }) {
  const [d, setD] = useState<Data | null>(null),
    [error, setError] = useState(''),
    [jobs, setJobs] = useState<JobRow[] | null>(null),
    [open, setOpen] = useState(false);
  const path = usePathname();
  // A smaller menu (icons only), remembered on this computer. Read after mounting to match the server render.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem(SIDEBAR) === 'collapsed'), []);
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR, c ? 'expanded' : 'collapsed');
      return !c;
    });
  const [companies, setCompanies] = useState<Record<string, Company>>({}),
    [inboxNew, setInboxNew] = useState(0);
  const reloadInbox = useCallback(() => {
    api<{ status: string }[]>(`/${id}/inbox`).then(
      (l) => setInboxNew(l.filter((x) => x.status === 'new').length),
      () => {},
    );
  }, [id]);
  const reloadJobs = useCallback(() => {
    api<JobRow[]>(`/${id}/jobs`).then(setJobs, () => setJobs([]));
  }, [id]);
  const reloadCompanies = useCallback(() => {
    api<Record<string, Company>>(`/${id}/companies`).then(setCompanies, () => {});
  }, [id]);
  useEffect(() => {
    api<Data>(`/${id}`).then(setD, (e) => setError(e.message));
    reloadJobs();
    reloadCompanies();
    reloadInbox();
  }, [id, reloadJobs, reloadCompanies, reloadInbox]);
  useEffect(() => {
    const h = setInterval(reloadInbox, 30000);
    return () => clearInterval(h);
  }, [reloadInbox]);
  useEffect(() => {
    if (d) document.documentElement.lang = d.config.uiLanguage;
  }, [d]);
  // Data may change on any page (a CV created, an application logged): refresh it when the page changes,
  // so Home and the getting-started steps are always up to date.
  const reloadPerson = useCallback(() => {
    api<Data>(`/${id}`).then(setD, () => {});
  }, [id]);
  const firstPath = useRef(true);
  useEffect(() => {
    setOpen(false);
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    reloadPerson();
    reloadJobs();
  }, [path, reloadPerson, reloadJobs]);
  const patch = useCallback((v: Partial<Data>) => setD((x) => x && { ...x, ...v }), []);
  if (error)
    return (
      <main className="home">
        <Callout tone="danger" title={error} />
        <Link href="/">← CvMaker</Link>
      </main>
    );
  const lang = d?.config.uiLanguage ?? DEFAULT_LANG;
  const t: T = translator(lang);
  setApiLanguage(lang);
  const nav: [string, string, LucideIcon][] = [
    ['', t('shell.home'), Home],
    ['/profile', t('common.profile'), User],
    ['/career', t('common.career'), Sparkles],
    ['/cv', 'CV', FileText],
    ['/search', t('common.search'), Search],
    ['/inbox', t('common.inbox'), Inbox],
    ['/jobs', t('common.jobs'), Briefcase],
    ['/calendar', t('common.calendar'), CalendarDays],
    ['/analysis', t('common.analysis'), BarChart3],
  ];
  const link = ([href, label, I]: [string, string, LucideIcon]) => {
    const full = `/p/${id}${href}`,
      current = href ? path.startsWith(full) : path === full;
    const n = href === '/inbox' ? inboxNew : 0;
    return (
      <Link
        key={href}
        href={full}
        className="nav"
        aria-current={current ? 'page' : undefined}
        data-tour={`nav${href || '/home'}`}
        title={collapsed ? label : undefined}
      >
        <I aria-hidden />
        <span className="grow nav-label">{label}</span>
        {n > 0 && (
          <span className="badge primary" aria-label={`${n} ${t('shell.new')}`}>
            {n}
          </span>
        )}
      </Link>
    );
  };
  return (
    <Toasts>
      <div className={`app ${collapsed ? 'collapsed' : ''}`}>
        <aside className={`sidebar ${open ? 'open' : ''}`} aria-label={t('shell.navigation')}>
          <Link href="/" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
            <Logo size={24} />
            <span className="nav-label">CvMaker</span>
            {isBeta() && (
              <span className="beta-badge nav-label" title={t('shell.betaHint', { version: APP_VERSION })}>
                {t('shell.beta')}
              </span>
            )}
          </Link>
          {d && (
            <div className="row person-row" title={collapsed ? d.config.name : undefined}>
              <span className="avatar" aria-hidden>
                {initials(d.config.name)}
              </span>
              <span
                className="grow nav-label"
                style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {d.config.name}
              </span>
            </div>
          )}
          <nav style={{ display: 'grid', gap: 2 }}>{nav.map(link)}</nav>
          <div className="grow" />
          <div className="sep" />
          {link(['/settings', t('common.settings'), Settings])}
          {link(['/help', t('common.help'), LifeBuoy])}
          <Link href="/" className="nav" title={collapsed ? t('shell.switchProfile') : undefined}>
            <Users aria-hidden />
            <span className="nav-label">{t('shell.switchProfile')}</span>
          </Link>
          <button
            type="button"
            className="nav sidebar-toggle"
            aria-expanded={!collapsed}
            title={collapsed ? t('shell.expandMenu') : undefined}
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
            <span className="nav-label">{collapsed ? t('shell.expandMenu') : t('shell.collapseMenu')}</span>
          </button>
          <Link
            href={`/p/${id}/settings#updates`}
            className="app-version nav-label"
            title={isBeta() ? t('shell.betaHint', { version: APP_VERSION }) : undefined}
          >
            {t('shell.version', { version: APP_VERSION })}
            {isBeta() && ` · ${t('shell.beta')}`}
          </Link>
        </aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden />}
        <div className="main">
          <div className="mobile-bar">
            <IconButton icon={Menu} label={t('shell.openMenu')} onClick={() => setOpen(true)} />
            <b>CvMaker</b>
          </div>
          {d ? (
            <C.Provider
              value={{
                id,
                d,
                patch,
                t,
                jobs,
                reloadJobs,
                lang,
                companies,
                reloadCompanies,
                inboxNew,
                reloadInbox,
                reloadPerson,
              }}
            >
              <ProgressWatcher />
              <FirstRunTour />
              <ShowMe />
              <UpdateBanner />
              {children}
            </C.Provider>
          ) : (
            <div className="page">
              <Skeleton h={30} w={240} />
              <Skeleton h={140} />
              <Skeleton h={220} />
            </div>
          )}
        </div>
      </div>
    </Toasts>
  );
}
export function SaveState({ state, retry, t }: { state: string; retry: () => void; t: T }) {
  if (state === 'idle') return null;
  if (state === 'error')
    return (
      <span className="save" style={{ color: 'var(--danger)' }} role="alert">
        {t('shell.notSaved')}{' '}
        <button className="btn ghost sm" onClick={retry}>
          {t('shell.retry')}
        </button>
      </span>
    );
  return (
    <span className="save" role="status">
      {state === 'saving' ? t('shell.saving') : t('shell.saved')}
    </span>
  );
}

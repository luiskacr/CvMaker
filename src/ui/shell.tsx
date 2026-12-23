'use client';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  FileText,
  Home,
  Inbox,
  Menu,
  Search,
  Settings,
  Sparkles,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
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
} from '../lib/schema.ts';
import { api, type T } from './api.ts';
import { Callout, IconButton, Skeleton, Toasts } from './kit.tsx';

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
  lang: 'es' | 'en';
  companies: Record<string, Company>;
  reloadCompanies: () => void;
  inboxNew: number;
  reloadInbox: () => void;
};
const C = createContext<Ctx | null>(null);
export const usePerson = () => useContext(C)!;

export function Shell({ id, children }: { id: string; children: ReactNode }) {
  const [d, setD] = useState<Data | null>(null),
    [error, setError] = useState(''),
    [jobs, setJobs] = useState<JobRow[] | null>(null),
    [open, setOpen] = useState(false);
  const path = usePathname();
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
  useEffect(() => setOpen(false), [path]);
  const patch = useCallback((v: Partial<Data>) => setD((x) => x && { ...x, ...v }), []);
  if (error)
    return (
      <main className="home">
        <Callout tone="danger" title={error} />
        <Link href="/">← CvMaker</Link>
      </main>
    );
  const lang = d?.config.uiLanguage ?? 'es',
    t: T = (es, en) => (lang === 'es' ? es : en);
  const nav: [string, string, LucideIcon][] = [
    ['', t('Inicio', 'Home'), Home],
    ['/profile', t('Perfil', 'Profile'), User],
    ['/career', t('Carrera', 'Career'), Sparkles],
    ['/cv', 'CV', FileText],
    ['/search', t('Buscar', 'Search'), Search],
    ['/inbox', t('Bandeja', 'Inbox'), Inbox],
    ['/jobs', t('Vacantes', 'Jobs'), Briefcase],
    ['/calendar', t('Calendario', 'Calendar'), CalendarDays],
    ['/analysis', t('Análisis', 'Analysis'), BarChart3],
  ];
  const link = ([href, label, I]: [string, string, LucideIcon]) => {
    const full = `/p/${id}${href}`,
      current = href ? path.startsWith(full) : path === full;
    const n = href === '/inbox' ? inboxNew : 0;
    return (
      <Link key={href} href={full} className="nav" aria-current={current ? 'page' : undefined}>
        <I aria-hidden />
        <span className="grow">{label}</span>
        {n > 0 && (
          <span className="badge primary" aria-label={`${n} ${t('nuevas', 'new')}`}>
            {n}
          </span>
        )}
      </Link>
    );
  };
  return (
    <Toasts>
      <div className="app">
        <aside className={`sidebar ${open ? 'open' : ''}`} aria-label={t('Navegación', 'Navigation')}>
          <Link href="/" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span className="logo">
              <FileText aria-hidden />
            </span>
            CvMaker
          </Link>
          {d && (
            <div className="row" style={{ padding: '4px 8px 10px', gap: 10 }}>
              <span className="avatar" aria-hidden>
                {initials(d.config.name)}
              </span>
              <span
                className="grow"
                style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {d.config.name}
              </span>
            </div>
          )}
          <nav style={{ display: 'grid', gap: 2 }}>{nav.map(link)}</nav>
          <div className="grow" />
          <div className="sep" />
          {link(['/settings', t('Ajustes', 'Settings'), Settings])}
          <Link href="/" className="nav">
            <Users aria-hidden />
            {t('Cambiar de perfil', 'Switch profile')}
          </Link>
        </aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden />}
        <div className="main">
          <div className="mobile-bar">
            <IconButton icon={Menu} label={t('Abrir menú', 'Open menu')} onClick={() => setOpen(true)} />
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
              }}
            >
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
export const companySlug = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
    .replace(/-$/, '');
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd(new Date());
export const daysSince = (iso: string) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : 0;
export const stageLabel = (s: Stage, t: T) =>
  ({
    saved: t('Guardada', 'Saved'),
    applied: t('Enviada', 'Applied'),
    in_process: t('En proceso', 'In process'),
    offer: t('Oferta', 'Offer'),
    closed: t('Cerrada', 'Closed'),
  })[s];
export const stageTone = (s: Stage) =>
  ({ saved: '', applied: 'info', in_process: 'primary', offer: 'success', closed: '' })[s];
export const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join('');
export const sourceName = (f: string, t: T, lang: string) => {
  const m = /^(\w+)-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(f);
  if (!m) return f;
  const date = new Date(Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6]));
  return `${m[1] === 'linkedin' ? 'LinkedIn' : t('CV o texto', 'CV or text')} · ${date.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}`;
};
export const fmtDate = (iso: string, lang: string) =>
  iso ? new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export function SaveState({ state, retry, t }: { state: string; retry: () => void; t: T }) {
  if (state === 'idle') return null;
  if (state === 'error')
    return (
      <span className="save" style={{ color: 'var(--danger)' }} role="alert">
        {t('No se guardó.', 'Not saved.')}{' '}
        <button className="btn ghost sm" onClick={retry}>
          {t('Reintentar', 'Retry')}
        </button>
      </span>
    );
  return (
    <span className="save" role="status">
      {state === 'saving' ? t('Guardando…', 'Saving…') : t('Guardado', 'Saved')}
    </span>
  );
}

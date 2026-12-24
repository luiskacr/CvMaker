'use client';
/**
 * Home. While getting started is not finished, it guides the person step by step. Afterwards (or when the
 * person hides the guide) it is the dashboard of the search: stages, what to do today, the next days and
 * recent jobs.
 */
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  CircleOff,
  Hourglass,
  MailQuestion,
  MessageSquare,
  Plug,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { businessDaysBetween } from '../../core/holidays.ts';
import type { CalEvent } from '../../core/schema.ts';
import { useMarkets } from '../markets.ts';
import { AiBadge, useAiMode, type AiMode } from '../ai.tsx';
import { api, type T } from '../api.ts';
import { Badge, Button, Card, Empty, Meter } from '../kit.tsx';
import { usePerson } from '../shell.tsx';
import { daysSince, fmtDate, stageLabel, stageTone, today } from '../format.ts';
import { useGuide, type Step } from '../onboarding.tsx';

export function Overview() {
  const { d, t } = usePerson();
  const guide = useGuide();
  return (
    <div className="page">
      <div className="stack-sm">
        <h1>
          {t('overview.hi')}, {d.config.name.split(' ')[0]}
        </h1>
        <p className="muted">
          {guide.showGuide ? t('overview.thisIsYourNextStep') : t('overview.dashboardIntro')}
        </p>
      </div>
      {guide.showGuide ? <Guide /> : <Dashboard />}
    </div>
  );
}

/** Getting started: the next step, then every step in two groups. The AI group can be skipped. */
function Guide() {
  const { id, t } = usePerson();
  const g = useGuide();
  const done = g.essentials.filter((s) => s.done).length;
  return (
    <>
      {g.aiUndecided ? (
        <AiChoice />
      ) : (
        g.next && (
          <Link
            href={`/p/${id}${g.next.href}`}
            className="card row"
            style={{ textDecoration: 'none', color: 'inherit', borderColor: 'var(--primary)' }}
          >
            <div className="grow">
              <h2>{g.next.title}</h2>
              <p className="muted">{g.next.text}</p>
            </div>
            <span className="btn primary">
              {t('common.start')}
              <ArrowRight aria-hidden />
            </span>
          </Link>
        )
      )}
      <Card
        title={t('guide.title')}
        action={
          <Button size="sm" variant="ghost" onClick={g.hide}>
            {t('guide.hide')}
          </Button>
        }
      >
        <p className="muted">{t('guide.intro')}</p>
        <div className="row">
          <div className="grow">
            <Meter value={done} max={g.essentials.length} label={`${done} / ${g.essentials.length}`} />
          </div>
          <span className="small muted">
            {done} {t('common.of')} {g.essentials.length}
          </span>
        </div>
        <h3 className="guide-group">{t('guide.essentials')}</h3>
        <GuideList id={id} steps={g.essentials} t={t} />
        <div className="row between" style={{ marginTop: 8 }}>
          <h3 className="guide-group row" style={{ gap: 8, margin: 0 }}>
            {t('guide.withAi')} <AiBadge t={t} />
          </h3>
          {g.aiActive && (
            <Button size="sm" variant="ghost" onClick={g.skipAi}>
              {t('guide.skipAi')}
            </Button>
          )}
        </div>
        {g.aiOff ? (
          <p className="small muted">
            {t('guide.aiOff')} <Link href={`/p/${id}/settings#ia`}>{t('ai.turnOn')}</Link>
          </p>
        ) : g.aiSkipped ? (
          <p className="small muted">
            {t('guide.aiSkipped')}{' '}
            <button className="link" onClick={g.show}>
              {t('guide.undoSkip')}
            </button>
          </p>
        ) : (
          <GuideList id={id} steps={g.aiSteps} t={t} start={g.essentials.length} />
        )}
      </Card>
    </>
  );
}

/**
 * First step: whether to use AI, answered right here. Everything works without AI; with a program, the next
 * step opens Settings to connect it and test it.
 */
function AiChoice() {
  const { t } = usePerson();
  const [, setMode] = useAiMode();
  const options: [AiMode, string, string, LucideIcon][] = [
    ['off', t('ai.modeOff'), t('ai.modeOffHint'), CircleOff],
    ['chat', t('ai.modeChat'), t('ai.modeChatHint'), MessageSquare],
    ['auto', t('ai.modeAuto'), t('ai.modeAutoHint'), Plug],
  ];
  return (
    <Card
      tour="ai-choice"
      className="card-highlight"
      title={
        <span className="row" style={{ gap: 8 }}>
          {t('guide.aiChoiceTitle')} <AiBadge t={t} />
        </span>
      }
    >
      <p className="muted">{t('guide.aiChoiceText')}</p>
      <div className="choice-grid">
        {options.map(([mode, label, hint, Icon]) => (
          <button key={mode} type="button" className="choice" onClick={() => setMode(mode)}>
            <Icon aria-hidden />
            <b>{label}</b>
            <span className="small muted">{hint}</span>
          </button>
        ))}
      </div>
      <p className="small muted">{t('guide.aiChoiceLater')}</p>
    </Card>
  );
}

/** Numbered steps; each one opens the page where it is done. */
function GuideList({ id, steps, t, start = 0 }: { id: string; steps: Step[]; t: T; start?: number }) {
  return (
    <ol className="guide">
      {steps.map((s, i) => (
        <li key={s.key}>
          <Link href={`/p/${id}${s.href}`} className={s.done ? 'done' : ''}>
            <span className="guide-mark" aria-hidden>
              {s.done ? <Check /> : start + i + 1}
            </span>
            <span className="grow">
              <b>{s.title}</b>
              <span className="small muted">{s.text}</span>
            </span>
            <span className="sr">{s.done ? t('overview.done') : t('overview.pending')}</span>
            <ChevronRight className="muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ol>
  );
}

type TodoItem = { key: string; href: string; icon: LucideIcon; title: string; sub: string; badge: ReactNode };

/** The dashboard once the person is set up. */
function Dashboard() {
  const { id, d, t, jobs, companies, lang } = usePerson();
  const g = useGuide();
  const [events, setEvents] = useState<CalEvent[] | null>(null);
  useEffect(() => {
    api<CalEvent[]>(`/${id}/calendar`).then(setEvents, () => setEvents([]));
  }, [id]);
  const day = today();
  // Follow-ups count business days in the main market: weekends and its holidays do not count.
  const { byId } = useMarkets();
  const holidays = byId(d.config.market)?.holidays ?? [];
  const workDaysSince = (iso: string) => (iso ? businessDaysBetween(iso.slice(0, 10), day, holidays) : 0);
  const list = jobs ?? [];
  const open = list.filter((j) => j.stage === 'applied' || j.stage === 'in_process' || j.stage === 'offer');
  const todo: TodoItem[] = [
    ...open
      .filter((j) => j.next.date && j.next.date <= day)
      .map((j) => ({
        key: `n${j.id}`,
        href: `/jobs/${j.id}`,
        icon: CalendarClock,
        title: j.next.text || t('common.nextStep'),
        sub: `${j.title} · ${j.company}`,
        badge: (
          <Badge tone={j.next.date < day ? 'danger' : 'warning'}>
            {j.next.date < day ? t('common.overdue') : t('common.today')}
          </Badge>
        ),
      })),
    ...(d.config.followUpDays
      ? open
          .filter((j) => !j.next.date && workDaysSince(j.lastAt) >= d.config.followUpDays)
          .map((j) => ({
            key: `f${j.id}`,
            href: `/jobs/${j.id}`,
            icon: MailQuestion,
            title: t('overview.noNewsForDaysYouCould', { days: workDaysSince(j.lastAt) }),
            sub: `${j.title} · ${j.company}`,
            badge: <Badge>{t('overview.suggestion')}</Badge>,
          }))
      : []),
    ...Object.values(companies)
      .filter((c) => c.waitUntil && c.waitUntil <= day && daysSince(c.waitUntil) <= 30)
      .map((c) => ({
        key: `c${c.name}`,
        href: '/jobs',
        icon: Hourglass,
        title: t('overview.youCanReapplyTo', { name: c.name }),
        sub: t('overview.waitedUntil', { fmtDate: fmtDate(c.waitUntil, lang) }),
        badge: null,
      })),
  ];
  const inTwoWeeks = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const upcoming = (events ?? []).filter((e) => e.date > day && e.date <= inTwoWeeks).slice(0, 6);
  const recent = [...list].sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, 5);
  const stages = (['saved', 'applied', 'in_process', 'offer'] as const).map((s) => ({
    stage: s,
    count: list.filter((j) => j.stage === s).length,
  }));
  const aiLeft = g.aiActive ? g.aiSteps.filter((s) => !s.done) : [];

  return (
    <>
      <div className="row">
        <Link className="btn primary" href={`/p/${id}/jobs?add=1`}>
          <Plus aria-hidden />
          {t('overview.addJob')}
        </Link>
        <Link className="btn secondary" href={`/p/${id}/search`}>
          <Search aria-hidden />
          {t('overview.findJobs')}
        </Link>
      </div>

      <div className="stage-grid">
        {stages.map(({ stage, count }) => (
          <Link key={stage} href={`/p/${id}/jobs`} className="card stat stage-card">
            <span className="v">{count}</span>
            <span className="l">
              <Badge tone={stageTone(stage)}>{stageLabel(stage, t)}</Badge>
            </span>
          </Link>
        ))}
      </div>

      <div className="grid" style={{ alignItems: 'start' }}>
        <Card title={t('overview.toDoToday')} action={<span className="muted small">{todo.length}</span>}>
          {todo.length ? (
            <ul className="today">
              {todo.map(({ key, href, icon: I, title, sub, badge }) => (
                <li key={key}>
                  <Link href={`/p/${id}${href}`}>
                    <span className="ti" aria-hidden>
                      <I size={16} />
                    </span>
                    <span className="grow">
                      <b>{title}</b>
                      <div className="small muted">{sub}</div>
                    </span>
                    {badge}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{t('overview.nothingToday')}</p>
          )}
        </Card>
        <Card
          title={t('overview.nextDays')}
          action={
            <Link className="small" href={`/p/${id}/calendar`}>
              {t('overview.openCalendar')}
            </Link>
          }
        >
          {upcoming.length ? (
            <ul className="today">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <Link href={`/p/${id}${e.jobId ? `/jobs/${e.jobId}` : '/calendar'}`}>
                    <span className="ti" aria-hidden>
                      <CalendarClock size={16} />
                    </span>
                    <span className="grow">
                      <b>{e.title}</b>
                      <div className="small muted">{e.detail}</div>
                    </span>
                    <span className="small muted">
                      {fmtDate(e.date, lang)}
                      {e.time ? ` · ${e.time}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{t('overview.nothingUpcoming')}</p>
          )}
        </Card>
      </div>

      <Card
        title={t('overview.recentJobs')}
        action={
          <Link className="small" href={`/p/${id}/jobs`}>
            {t('overview.seeAllJobs')}
          </Link>
        }
      >
        {recent.length ? (
          <ul className="today">
            {recent.map((j) => (
              <li key={j.id}>
                <Link href={`/p/${id}/jobs/${j.id}`}>
                  <span className="grow">
                    <b>{j.title || t('common.job')}</b>
                    <div className="small muted">
                      {j.company}
                      {j.stage === 'in_process' && j.step ? ` · ${j.step}` : ''}
                    </div>
                  </span>
                  <Badge tone={stageTone(j.stage)}>{stageLabel(j.stage, t)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={Plus} title={t('overview.noJobsYet')}>
            {t('overview.noJobsYetText')}
          </Empty>
        )}
      </Card>

      {aiLeft.length > 0 && (
        <Card
          title={
            <span className="row" style={{ gap: 8 }}>
              {t('overview.aiSuggestions')} <AiBadge t={t} />
            </span>
          }
          action={
            <Button size="sm" variant="ghost" onClick={g.skipAi}>
              {t('guide.hide')}
            </Button>
          }
        >
          <GuideList id={id} steps={aiLeft} t={t} />
        </Card>
      )}

      {g.hidden && (
        <p className="small muted">
          <button className="link" onClick={g.show}>
            {t('guide.showAgain')}
          </button>
        </p>
      )}
    </>
  );
}

'use client';
import {
  CalendarClock,
  Check,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Hourglass,
  List,
  MailQuestion,
  Plus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CalEvent } from '../../core/schema.ts';
import { api, type T } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Dialog,
  Empty,
  Field,
  PageHeader,
  Segmented,
  Skeleton,
  useToast,
} from '../kit.tsx';
import { usePerson } from '../shell.tsx';
import { today, ymd } from '../format.ts';
import { holidaysInYear } from '../../core/holidays.ts';
import { marketName, type MarketEntry } from '../../core/markets.ts';
import { useMarkets } from '../markets.ts';

const ICON = { interview: Users, next: CalendarClock, followup: MailQuestion, wait: Hourglass };
const kindLabel = (k: CalEvent['kind'], t: T) =>
  ({
    interview: t('common.interview'),
    next: t('common.nextStep'),
    followup: t('common.suggestedFollowUp'),
    wait: t('calendarPage.waitEnds'),
  })[k];
const tone = { interview: 'primary', next: 'warning', followup: '', wait: 'info' } as const;

export function CalendarPage() {
  const { id, d, t, lang, jobs, reloadJobs } = usePerson(),
    toast = useToast();
  const [list, setList] = useState<CalEvent[] | null>(null),
    [view, setView] = useState<'month' | 'agenda'>('month'),
    [month, setMonth] = useState(() => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), 1);
    });
  const [add, setAdd] = useState<{
      open: boolean;
      jobId: string;
      kind: 'interview' | 'next';
      at: string;
      text: string;
    }>({ open: false, jobId: '', kind: 'interview', at: '', text: '' }),
    [error, setError] = useState('');
  const load = useCallback(() => api<CalEvent[]>(`/${id}/calendar`).then(setList, () => setList([])), [id]);
  useEffect(() => {
    void load();
  }, [load]);
  const day = today(),
    applied = (jobs ?? []).filter((j) => j.appliedAt && j.stage !== 'closed');
  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    (list ?? []).forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [list]);
  const cells = useMemo(() => {
    const first = new Date(month),
      start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(lang, { weekday: 'short' }),
  );
  const chip = (e: CalEvent) => {
    const I = ICON[e.kind];
    const inner = (
      <>
        <I size={12} aria-hidden />
        <span className="cal-t">
          {e.time && `${e.time} `}
          {e.title}
        </span>
      </>
    );
    return e.jobId ? (
      <Link
        key={e.id}
        href={`/p/${id}/jobs/${e.jobId}`}
        className={`cal-chip ${e.kind}`}
        title={`${kindLabel(e.kind, t)} · ${e.title} · ${e.detail}`}
      >
        {inner}
      </Link>
    ) : (
      <span key={e.id} className={`cal-chip ${e.kind}`} title={`${kindLabel(e.kind, t)} · ${e.title}`}>
        {inner}
      </span>
    );
  };
  // Holidays of the countries where the person is looking, each one can be hidden to keep the calendar light.
  const { byId } = useMarkets();
  const holidayMarkets = d.config.markets
    .map(byId)
    .filter((m): m is MarketEntry => !!m && m.holidays.length > 0);
  const [hiddenHolidays, setHiddenHolidays] = useState<string[]>([]);
  useEffect(() => {
    try {
      setHiddenHolidays(JSON.parse(localStorage.getItem('cvmaker.calendar.hiddenHolidays') ?? '[]'));
    } catch {
      setHiddenHolidays([]);
    }
  }, []);
  const toggleHolidays = (marketId: string) => {
    const next = hiddenHolidays.includes(marketId)
      ? hiddenHolidays.filter((x) => x !== marketId)
      : [...hiddenHolidays, marketId];
    setHiddenHolidays(next);
    localStorage.setItem('cvmaker.calendar.hiddenHolidays', JSON.stringify(next));
  };
  const holidaysByDate = useMemo(() => {
    const map = new Map<string, { name: string; market: string }[]>();
    const years = new Set([
      month.getFullYear() - 1,
      month.getFullYear(),
      month.getFullYear() + 1,
      new Date().getFullYear(),
    ]);
    for (const m of holidayMarkets) {
      if (hiddenHolidays.includes(m.id)) continue;
      for (const y of years) {
        for (const h of holidaysInYear(m.holidays, y, lang)) {
          map.set(h.date, [...(map.get(h.date) ?? []), { name: h.name, market: marketName(m, lang) }]);
        }
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, lang, hiddenHolidays, holidayMarkets.map((m) => m.id).join()]);
  const inSixtyDays = ymd(new Date(Date.now() + 60 * 864e5));
  const upcomingHolidays = [...holidaysByDate]
    .filter(([date]) => date >= day && date <= inSixtyDays)
    .flatMap(([date, hs]) => hs.map((h) => ({ date, ...h })));
  const upcoming = (list ?? []).filter((e) => e.date >= day);
  const agenda = [
    ...upcoming.map((e) => ({ date: e.date, event: e, holiday: null })),
    ...upcomingHolidays.map((h) => ({ date: h.date, event: null, holiday: h })),
  ].sort((a, b) => `${a.date}${a.event?.time ?? ''}`.localeCompare(`${b.date}${b.event?.time ?? ''}`));
  const save = async () => {
    setError('');
    try {
      await api(`/${id}/calendar`, 'POST', add);
      toast(t('calendarPage.addedToTheCalendar'));
      setAdd({ ...add, open: false, text: '' });
      await load();
      reloadJobs();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="page">
      <PageHeader
        title={t('common.calendar')}
        description={t('calendarPage.interviewsNextStepsSuggestedFollowUps')}
      >
        <Segmented
          label={t('common.view')}
          value={view}
          onChange={setView}
          items={[
            ['month', t('calendarPage.month'), CalendarDays],
            ['agenda', t('calendarPage.agenda'), List],
          ]}
        />
        <a className="btn secondary" href={`/api/people/${id}/calendar/cvmaker.ics`} download>
          <Download aria-hidden />
          .ics
        </a>
        <Button
          variant="primary"
          icon={Plus}
          disabled={!applied.length}
          title={applied.length ? '' : t('calendarPage.logAnApplicationFirst')}
          onClick={() =>
            setAdd({
              open: true,
              jobId: applied[0]?.id ?? '',
              kind: 'interview',
              at: `${day}T09:00`,
              text: '',
            })
          }
        >
          {t('calendarPage.schedule')}
        </Button>
      </PageHeader>
      {holidayMarkets.length > 0 && (
        <div className="row" style={{ gap: 8 }} data-tour="calendar-holidays">
          <span className="small muted">{t('calendarPage.holidaysOf')}</span>
          {holidayMarkets.map((m) => {
            const on = !hiddenHolidays.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={`btn sm ${on ? 'primary' : 'secondary'}`}
                aria-pressed={on}
                onClick={() => toggleHolidays(m.id)}
              >
                {on && <Check aria-hidden />}
                {marketName(m, lang)}
              </button>
            );
          })}
        </div>
      )}
      {list === null ? (
        <Skeleton h={400} />
      ) : view === 'month' ? (
        <div className="card" style={{ padding: 12 }}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <div className="row">
              <Button
                size="sm"
                variant="ghost"
                icon={ChevronLeft}
                aria-label={t('calendarPage.previousMonth')}
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              />
              <h2 style={{ minWidth: 180, textAlign: 'center' }}>
                {((x) => x.charAt(0).toUpperCase() + x.slice(1))(
                  month.toLocaleDateString(lang, { month: 'long', year: 'numeric' }),
                )}
              </h2>
              <Button
                size="sm"
                variant="ghost"
                icon={ChevronRight}
                aria-label={t('calendarPage.nextMonth')}
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const d = new Date();
                setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
              }}
            >
              {t('common.today')}
            </Button>
          </div>
          <div className="cal" role="grid" aria-label={t('calendarPage.monthCalendar')}>
            {weekdays.map((w) => (
              <div key={w} className="cal-h" role="columnheader">
                {w}
              </div>
            ))}
            {cells.map((d) => {
              const k = ymd(d),
                evs = byDate.get(k) ?? [],
                other = d.getMonth() !== month.getMonth();
              return (
                <div
                  key={k}
                  role="gridcell"
                  className={`cal-d${other ? ' other' : ''}${k === day ? ' today' : ''}${holidaysByDate.has(k) ? ' holiday' : ''}`}
                  aria-label={`${d.toLocaleDateString(lang, { dateStyle: 'full' })}: ${evs.length} ${t('calendarPage.events')}`}
                >
                  <span className="cal-n">{d.getDate()}</span>
                  {(holidaysByDate.get(k) ?? []).map((h) => (
                    <span
                      key={h.market + h.name}
                      className="cal-holiday"
                      title={`${t('calendarPage.holiday')} · ${h.market}: ${h.name}`}
                    >
                      {h.name}
                      {holidayMarkets.length > 1 && <span className="muted"> · {h.market}</span>}
                    </span>
                  ))}
                  {evs.slice(0, 3).map(chip)}
                  {evs.length > 3 && <span className="small muted">+{evs.length - 3}</span>}
                </div>
              );
            })}
          </div>
          <div className="legend" style={{ marginTop: 10 }}>
            {holidayMarkets.length > 0 && (
              <span>
                <span className="cal-holiday-swatch" aria-hidden />
                {t('calendarPage.holiday')}
              </span>
            )}
            {(['interview', 'next', 'followup', 'wait'] as const).map((k) => {
              const I = ICON[k];
              return (
                <span key={k}>
                  <I size={12} aria-hidden />
                  {kindLabel(k, t)}
                </span>
              );
            })}
          </div>
        </div>
      ) : !agenda.length ? (
        <Empty icon={CalendarDays} title={t('calendarPage.nothingScheduled')}>
          {t('calendarPage.interviewsAndDatedNextStepsShow')}
        </Empty>
      ) : (
        <div className="card stack-sm">
          <div className="list">
            {agenda.map(({ date, event: e, holiday }) =>
              holiday ? (
                <div
                  key={`h-${date}-${holiday.market}-${holiday.name}`}
                  className="row"
                  style={{ flexWrap: 'nowrap', alignItems: 'start' }}
                >
                  <div style={{ minWidth: 110 }}>
                    <b className="small">
                      {new Date(`${date}T00:00:00`).toLocaleDateString(lang, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </b>
                  </div>
                  <div className="grow stack-sm" style={{ gap: 2 }}>
                    <span className="row" style={{ gap: 6 }}>
                      <Badge>{t('calendarPage.holiday')}</Badge>
                      {holiday.name}
                    </span>
                    <span className="small muted">{holiday.market}</span>
                  </div>
                </div>
              ) : (
                e && (
                  <div key={e.id} className="row" style={{ flexWrap: 'nowrap', alignItems: 'start' }}>
                    <div style={{ minWidth: 110 }}>
                      <b className="small">
                        {new Date(`${e.date}T00:00:00`).toLocaleDateString(lang, {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                        })}
                      </b>
                      {e.time && <div className="small muted">{e.time}</div>}
                    </div>
                    <div className="grow stack-sm" style={{ gap: 2 }}>
                      <span className="row" style={{ gap: 6 }}>
                        <Badge tone={tone[e.kind]}>{kindLabel(e.kind, t)}</Badge>
                        {e.jobId ? <Link href={`/p/${id}/jobs/${e.jobId}`}>{e.title}</Link> : e.title}
                      </span>
                      <span className="small muted">{e.detail}</span>
                    </div>
                    <a
                      className="btn ghost sm"
                      href={`/api/people/${id}/calendar/cvmaker.ics/${encodeURIComponent(e.id)}`}
                      download
                      aria-label={t('calendarPage.downloadEvent')}
                    >
                      <Download aria-hidden />
                      .ics
                    </a>
                  </div>
                )
              ),
            )}
          </div>
        </div>
      )}
      <p className="muted small">{t('calendarPage.theIcsFileOpensInGoogle')}</p>
      <Dialog
        open={add.open}
        onClose={() => setAdd({ ...add, open: false })}
        title={t('calendarPage.schedule')}
        footer={
          <>
            <Button onClick={() => setAdd({ ...add, open: false })}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={!add.jobId || !add.at} onClick={save}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <Field label={t('common.job')}>
          <select
            className="input"
            value={add.jobId}
            onChange={(e) => setAdd({ ...add, jobId: e.target.value })}
          >
            {applied.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.company}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid">
          <Field label={t('calendarPage.what')}>
            <select
              className="input"
              value={add.kind}
              onChange={(e) => setAdd({ ...add, kind: e.target.value as 'interview' })}
            >
              <option value="interview">{t('common.interviewOrCall')}</option>
              <option value="next">{t('calendarPage.nextStepDate')}</option>
            </select>
          </Field>
          <Field label={t('common.when')}>
            <input
              className="input"
              type={add.kind === 'interview' ? 'datetime-local' : 'date'}
              value={add.kind === 'interview' ? add.at : add.at.slice(0, 10)}
              onChange={(e) => setAdd({ ...add, at: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('calendarPage.detail')}>
          <input
            className="input"
            value={add.text}
            onChange={(e) => setAdd({ ...add, text: e.target.value })}
            placeholder={t('calendarPage.eGTechnicalInterviewWithThe')}
          />
        </Field>
        {error && <Callout tone="danger" title={error} />}
      </Dialog>
    </div>
  );
}

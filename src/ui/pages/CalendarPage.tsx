'use client';
import {
  CalendarClock,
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
import type { CalEvent } from '../../lib/calendar.ts';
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
import { today, usePerson, ymd } from '../shell.tsx';

const ICON = { interview: Users, next: CalendarClock, followup: MailQuestion, wait: Hourglass };
const kindLabel = (k: CalEvent['kind'], t: T) =>
  ({
    interview: t('Entrevista', 'Interview'),
    next: t('Próximo paso', 'Next step'),
    followup: t('Seguimiento sugerido', 'Suggested follow-up'),
    wait: t('Fin de espera', 'Wait ends'),
  })[k];
const tone = { interview: 'primary', next: 'warning', followup: '', wait: 'info' } as const;

export function CalendarPage() {
  const { id, t, lang, jobs, reloadJobs } = usePerson(),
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
  const upcoming = (list ?? []).filter((e) => e.date >= day);
  const save = async () => {
    setError('');
    try {
      await api(`/${id}/calendar`, 'POST', add);
      toast(t('Agregado al calendario', 'Added to the calendar'));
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
        title={t('Calendario', 'Calendar')}
        description={t(
          'Entrevistas, próximos pasos, seguimientos sugeridos y fechas para volver a aplicar.',
          'Interviews, next steps, suggested follow-ups and reapply dates.',
        )}
      >
        <Segmented
          label={t('Vista', 'View')}
          value={view}
          onChange={setView}
          items={[
            ['month', t('Mes', 'Month'), CalendarDays],
            ['agenda', t('Agenda', 'Agenda'), List],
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
          title={applied.length ? '' : t('Registre una postulación primero', 'Log an application first')}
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
          {t('Agendar', 'Schedule')}
        </Button>
      </PageHeader>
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
                aria-label={t('Mes anterior', 'Previous month')}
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
                aria-label={t('Mes siguiente', 'Next month')}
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
              {t('Hoy', 'Today')}
            </Button>
          </div>
          <div className="cal" role="grid" aria-label={t('Calendario del mes', 'Month calendar')}>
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
                  className={`cal-d${other ? ' other' : ''}${k === day ? ' today' : ''}`}
                  aria-label={`${d.toLocaleDateString(lang, { dateStyle: 'full' })}: ${evs.length} ${t('eventos', 'events')}`}
                >
                  <span className="cal-n">{d.getDate()}</span>
                  {evs.slice(0, 3).map(chip)}
                  {evs.length > 3 && <span className="small muted">+{evs.length - 3}</span>}
                </div>
              );
            })}
          </div>
          <div className="legend" style={{ marginTop: 10 }}>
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
      ) : !upcoming.length ? (
        <Empty icon={CalendarDays} title={t('Nada agendado', 'Nothing scheduled')}>
          {t(
            'Las entrevistas y los próximos pasos con fecha aparecen aquí.',
            'Interviews and dated next steps show up here.',
          )}
        </Empty>
      ) : (
        <div className="card stack-sm">
          <div className="list">
            {upcoming.map((e) => (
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
                  aria-label={t('Descargar evento', 'Download event')}
                >
                  <Download aria-hidden />
                  .ics
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="muted small">
        {t(
          'El archivo .ics se abre con Google Calendar, Outlook o Calendario de Apple. Es una copia: si cambia algo aquí, descárguelo de nuevo.',
          'The .ics file opens in Google Calendar, Outlook or Apple Calendar. It is a copy: if something changes here, download it again.',
        )}
      </p>
      <Dialog
        open={add.open}
        onClose={() => setAdd({ ...add, open: false })}
        title={t('Agendar', 'Schedule')}
        footer={
          <>
            <Button onClick={() => setAdd({ ...add, open: false })}>{t('Cancelar', 'Cancel')}</Button>
            <Button variant="primary" disabled={!add.jobId || !add.at} onClick={save}>
              {t('Guardar', 'Save')}
            </Button>
          </>
        }
      >
        <Field label={t('Vacante', 'Job')}>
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
          <Field label={t('Qué', 'What')}>
            <select
              className="input"
              value={add.kind}
              onChange={(e) => setAdd({ ...add, kind: e.target.value as 'interview' })}
            >
              <option value="interview">{t('Entrevista o llamada', 'Interview or call')}</option>
              <option value="next">{t('Próximo paso (fecha)', 'Next step (date)')}</option>
            </select>
          </Field>
          <Field label={t('Cuándo', 'When')}>
            <input
              className="input"
              type={add.kind === 'interview' ? 'datetime-local' : 'date'}
              value={add.kind === 'interview' ? add.at : add.at.slice(0, 10)}
              onChange={(e) => setAdd({ ...add, at: e.target.value })}
            />
          </Field>
        </div>
        <Field label={t('Detalle', 'Detail')}>
          <input
            className="input"
            value={add.text}
            onChange={(e) => setAdd({ ...add, text: e.target.value })}
            placeholder={t(
              'Ej.: Entrevista técnica con el líder del equipo (Teams)',
              'E.g.: Technical interview with the team lead (Teams)',
            )}
          />
        </Field>
        {error && <Callout tone="danger" title={error} />}
      </Dialog>
    </div>
  );
}

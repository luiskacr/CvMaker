/** Calendar: interviews, next steps, suggested follow-ups and "can apply again" dates, plus .ics export. */
import { logEvent } from '../../core/application.ts';
import { addBusinessDays } from '../../core/holidays.ts';
import { translator } from '../../core/i18n.ts';
import { getMarket } from './markets.ts';
import { Application, stage, type CalEvent } from '../../core/schema.ts';
import { UserError } from '../errors.ts';
import { jobPath, listJobIds, readJobMeta } from '../storage/jobs.ts';
import { listCompanies, loadPerson } from '../storage/people.ts';
import { readOptional, SAFE_ID, writeData } from '../storage/store.ts';

const pad = (n: number) => String(n).padStart(2, '0');
/** Local date and time of an ISO timestamp. */
const localParts = (iso: string) => {
  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
};

export async function calendarEvents(person: string): Promise<CalEvent[]> {
  const { config } = await loadPerson(person);
  const t = translator(config.uiLanguage);
  const out: CalEvent[] = [];

  const holidays = getMarket(config.market).holidays;
  for (const jobId of await listJobIds(person)) {
    const meta = await readJobMeta(person, jobId);
    const app = await readOptional(jobPath(person, jobId, 'application.json'), Application);
    if (!meta || !app) continue;
    const base = { detail: `${meta.title} · ${meta.company}`, jobId, company: meta.company };

    for (const e of app.events.filter((x) => x.type === 'interview')) {
      out.push({
        id: `i-${jobId}-${e.id}`,
        ...localParts(e.at),
        kind: 'interview',
        title: e.text || t('common.interview'),
        ...base,
      });
    }
    if (app.next.date && !app.closed) {
      out.push({
        id: `n-${jobId}`,
        date: app.next.date,
        time: '',
        kind: 'next',
        title: app.next.text || t('common.nextStep'),
        ...base,
      });
    }
    const current = stage(app);
    const lastActivity = app.events.at(-1)?.at ?? app.appliedAt;
    if (
      config.followUpDays &&
      !app.next.date &&
      (current === 'applied' || current === 'in_process') &&
      lastActivity
    ) {
      // Business days in the person's main market: weekends and its holidays do not count.
      const date = addBusinessDays(localParts(lastActivity).date, config.followUpDays, holidays);
      out.push({
        id: `f-${jobId}`,
        date,
        time: '',
        kind: 'followup',
        title: t('common.suggestedFollowUp'),
        ...base,
      });
    }
  }

  for (const [slug, c] of Object.entries(await listCompanies(person))) {
    if (!c.waitUntil) continue;
    out.push({
      id: `w-${slug}.yml`,
      date: c.waitUntil,
      time: '',
      kind: 'wait',
      title: t('calendar.youCanApplyToAgain', { name: c.name }),
      detail: c.note,
      jobId: '',
      company: c.name,
    });
  }
  return out.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

/** Schedules an interview (an event in the history) or sets the next step of an application. */
export async function addCalendarEvent(
  person: string,
  body: { jobId?: unknown; kind?: unknown; at?: unknown; text?: unknown },
) {
  const jobId = String(body.jobId ?? '');
  const at = String(body.at ?? '');
  const text = String(body.text ?? '')
    .trim()
    .slice(0, 300);
  if (!SAFE_ID.test(jobId) || !/^\d{4}-\d{2}-\d{2}/.test(at)) throw new UserError('errors.invalidData');
  const file = jobPath(person, jobId, 'application.json');
  const app = await readOptional(file, Application);
  if (!app?.appliedAt) {
    throw new UserError('errors.logApplicationOfJob');
  }
  const { config } = await loadPerson(person);
  const t = translator(config.uiLanguage);
  const next =
    body.kind === 'next'
      ? { ...app, next: { text: text || t('common.nextStep'), date: at.slice(0, 10) } }
      : logEvent(app, 'interview', text || t('common.interview'), new Date(at).toISOString());
  await writeData(file, next);
}

// --- iCalendar (RFC 5545) ---

const escapeIcs = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Lines longer than 75 octets must be folded. */
const fold = (line: string) => (line.length <= 74 ? line : line.match(/.{1,74}/g)!.join('\r\n '));

/** An .ics file for Google Calendar, Outlook or Apple Calendar. Events without time are all-day. */
export function toIcs(list: CalEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CvMaker//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:CvMaker',
  ];
  for (const e of list) {
    const day = e.date.replace(/-/g, '');
    const next = new Date(`${e.date}T00:00:00`);
    next.setDate(next.getDate() + 1);
    const nextDay = `${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`;
    const when = e.time
      ? [`DTSTART:${day}T${e.time.replace(':', '')}00`, 'DURATION:PT1H']
      : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${nextDay}`];
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@cvmaker`,
      `DTSTAMP:${stamp}`,
      ...when,
      fold(`SUMMARY:${escapeIcs(e.title)}`),
      fold(`DESCRIPTION:${escapeIcs(e.detail)}`),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

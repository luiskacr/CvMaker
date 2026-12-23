import { randomUUID } from 'node:crypto';
import { UserError } from './files.ts';
import { Application, Company, Config, JobMeta, stage } from './schema.ts';
import * as db from './store.ts';

/** Todo lo que tiene fecha en la búsqueda: entrevistas, próximos pasos, seguimientos sugeridos y esperas. */
export type CalEvent = {
  id: string;
  date: string;
  time: string;
  kind: 'interview' | 'next' | 'followup' | 'wait';
  title: string;
  detail: string;
  jobId: string;
  company: string;
};
const local = (iso: string) => {
  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
};

export async function events(id: string): Promise<CalEvent[]> {
  const out: CalEvent[] = [],
    config = Config.parse(await db.read(db.dir(id, 'config.yml')));
  for (const j of (await db.list(db.dir(id, 'jobs'))).filter((x) => db.SAFE.test(x))) {
    const m = JobMeta.safeParse(await db.read(db.dir(id, 'jobs', j, 'job.yml'))),
      a = Application.safeParse(await db.read(db.dir(id, 'jobs', j, 'application.json')));
    if (!m.success || !a.success) continue;
    const app = a.data,
      name = `${m.data.title} · ${m.data.company}`;
    for (const e of app.events.filter((x) => x.type === 'interview'))
      out.push({
        id: `i-${j}-${e.id}`,
        ...local(e.at),
        kind: 'interview',
        title: e.text || 'Entrevista',
        detail: name,
        jobId: j,
        company: m.data.company,
      });
    if (app.next.date && !app.closed)
      out.push({
        id: `n-${j}`,
        date: app.next.date,
        time: '',
        kind: 'next',
        title: app.next.text || 'Próximo paso',
        detail: name,
        jobId: j,
        company: m.data.company,
      });
    const st = stage(app),
      last = app.events.at(-1)?.at ?? app.appliedAt;
    if (config.followUpDays && !app.next.date && (st === 'applied' || st === 'in_process') && last) {
      const d = new Date(last);
      d.setDate(d.getDate() + config.followUpDays);
      out.push({
        id: `f-${j}`,
        ...local(d.toISOString()),
        time: '',
        kind: 'followup',
        title: 'Seguimiento sugerido',
        detail: name,
        jobId: j,
        company: m.data.company,
      });
    }
  }
  for (const f of (await db.list(db.dir(id, 'companies'))).filter((x) => x.endsWith('.yml'))) {
    const c = Company.safeParse(await db.read(db.dir(id, 'companies', f)));
    if (c.success && c.data.waitUntil)
      out.push({
        id: `w-${f}`,
        date: c.data.waitUntil,
        time: '',
        kind: 'wait',
        title: `Puede volver a aplicar a ${c.data.name}`,
        detail: c.data.note,
        jobId: '',
        company: c.data.name,
      });
  }
  return out.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

/** Agenda una entrevista (evento del historial) o un próximo paso en una postulación. */
export async function addEvent(
  id: string,
  b: { jobId?: unknown; kind?: unknown; at?: unknown; text?: unknown },
) {
  const j = String(b.jobId ?? ''),
    at = String(b.at ?? ''),
    text = String(b.text ?? '')
      .trim()
      .slice(0, 300);
  if (!db.SAFE.test(j) || !/^\d{4}-\d{2}-\d{2}/.test(at))
    throw new UserError('Datos no válidos / Invalid data');
  const file = db.dir(id, 'jobs', j, 'application.json'),
    a = Application.safeParse(await db.read(file));
  if (!a.success || !a.data.appliedAt)
    throw new UserError('Primero registre la postulación de esa vacante / Log the application first');
  const app = a.data;
  if (b.kind === 'next') app.next = { text: text || 'Próximo paso', date: at.slice(0, 10) };
  else
    app.events.push({
      id: randomUUID().slice(0, 8),
      at: new Date(at).toISOString(),
      type: 'interview',
      text: text || 'Entrevista',
    });
  await db.write(file, app);
}

const esc = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (line: string) => (line.length <= 74 ? line : line.match(/.{1,74}/g)!.join('\r\n '));
/** Archivo .ics para Google Calendar, Outlook o Apple Calendar. */
export function ics(list: CalEvent[]): string {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CvMaker//ES',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:CvMaker',
  ];
  for (const e of list) {
    const d = e.date.replace(/-/g, ''),
      next = new Date(`${e.date}T00:00:00`);
    next.setDate(next.getDate() + 1);
    const end = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@cvmaker`,
      `DTSTAMP:${now}`,
      ...(e.time
        ? [`DTSTART:${d}T${e.time.replace(':', '')}00`, `DURATION:PT1H`]
        : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`]),
      fold(`SUMMARY:${esc(e.title)}`),
      fold(`DESCRIPTION:${esc(e.detail)}`),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

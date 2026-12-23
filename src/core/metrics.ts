/**
 * Search metrics and the job summaries sent to the AI for patterns, offers and email matching.
 * Pure functions: the job repository loads the data.
 */
import { stage, type Application, type Interview, type JobMeta, type JobResult } from './schema.ts';

/** What metrics need from each job. */
export type JobSummary = {
  id: string;
  meta: JobMeta;
  app: Application | null;
  analysis: JobResult | null;
  interview: Interview | null;
};
type Applied = JobSummary & { app: Application };

/** Event types that count as a reply from the company. */
const REPLY_EVENTS = new Set(['email_in', 'step', 'interview', 'closed']);
const daysBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 864e5;
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const isApplied = (x: JobSummary): x is Applied => !!x.app?.appliedAt;

/** Date of the first reply after applying. Closing a job for "no response" is not a reply. */
function firstReply(x: Applied): string | undefined {
  return x.app.events
    .filter(
      (e) =>
        REPLY_EVENTS.has(e.type) &&
        e.at > x.app.appliedAt &&
        !(e.type === 'closed' && x.app.closed?.reason === 'no_response'),
    )
    .map((e) => e.at)
    .sort()[0];
}

function mondayOf(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Descriptive metrics. With few cases they prove nothing, and the UI says so. */
export function metrics(list: JobSummary[], now = new Date()) {
  const applied = list.filter(isApplied);
  const replied = applied.filter((x) => firstReply(x));
  const interviewed = applied.filter(
    (x) =>
      x.app.events.some((e) => e.type === 'interview') ||
      x.app.current >= 2 ||
      (x.interview?.debriefs.length ?? 0) > 0,
  );
  const offers = applied.filter(
    (x) => stage(x.app) === 'offer' || ['accepted', 'declined'].includes(x.app.closed?.reason ?? ''),
  );

  const channels = new Map<string, { applied: number; responded: number }>();
  for (const x of applied) {
    const name = x.app.channel || '—';
    const value = channels.get(name) ?? { applied: 0, responded: 0 };
    value.applied++;
    if (firstReply(x)) value.responded++;
    channels.set(name, value);
  }

  const reasons = new Map<string, number>();
  for (const x of list)
    if (x.app?.closed) reasons.set(x.app.closed.reason, (reasons.get(x.app.closed.reason) ?? 0) + 1);

  const weeks: { week: string; count: number }[] = [];
  const thisWeek = mondayOf(now);
  for (let i = 11; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const count = applied.filter((x) => {
      const at = new Date(x.app.appliedAt);
      return at >= start && at < end;
    }).length;
    weeks.push({ week: start.toISOString().slice(0, 10), count });
  }

  return {
    funnel: [
      { key: 'saved', value: list.length },
      { key: 'applied', value: applied.length },
      { key: 'responded', value: replied.length },
      { key: 'interview', value: interviewed.length },
      { key: 'offer', value: offers.length },
    ],
    channels: [...channels].map(([channel, v]) => ({ channel, ...v })).sort((a, b) => b.applied - a.applied),
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    weeks,
    responseDays: median(replied.map((x) => daysBetween(x.app.appliedAt, firstReply(x)!))),
    closed: list.filter((x) => x.app?.closed).length,
  };
}
export type Metrics = ReturnType<typeof metrics>;

const history = (a: Application, n: number) =>
  a.events.slice(-n).map((e) => `${e.at.slice(0, 10)} ${e.type}: ${e.text}`);

/** Applications without full job texts, for the AI to look for patterns. */
export const forPatterns = (list: JobSummary[]) =>
  list.filter(isApplied).map((x) => ({
    id: x.id,
    title: x.meta.title,
    company: x.meta.company,
    channel: x.app.channel,
    applied: x.app.appliedAt.slice(0, 10),
    stage: stage(x.app),
    step: x.app.steps[x.app.current]?.name,
    closed: x.app.closed
      ? {
          reason: x.app.closed.reason,
          at: x.app.closed.at,
          hoursSinceApplying: Math.round(daysBetween(x.app.appliedAt, x.app.closed.at) * 24),
          note: x.app.closed.note,
        }
      : null,
    requirementsWithoutEvidence:
      x.analysis?.requirements
        .filter((r) => r.kind === 'essential' && r.status === 'missing')
        .map((r) => r.text) ?? [],
    recommendation: x.analysis?.decision.value ?? '',
    interviewImprovements: x.interview?.debriefs.flatMap((d) => d.result.improve.map((i) => i.point)) ?? [],
    history: history(x.app, 8),
  }));

/** Offers with their details, for the AI to compare them. */
export const forOffers = (list: JobSummary[]) =>
  list
    .filter((x) => x.interview?.offerDetails || x.interview?.offer)
    .map((x) => ({
      id: x.id,
      title: x.meta.title,
      company: x.meta.company,
      offer: x.interview!.offerDetails,
      offerText: x.interview!.offer,
      jobWorkMode: x.analysis?.remote ?? null,
    }));

/** Open applications, for the AI to match emails to them. */
export const forMail = (list: JobSummary[]) =>
  list
    .filter(isApplied)
    .filter((x) => !x.app.closed)
    .map((x) => ({
      id: x.id,
      title: x.meta.title,
      company: x.meta.company,
      step: x.app.steps[x.app.current]?.name,
      applied: x.app.appliedAt.slice(0, 10),
      contacts: x.app.contacts.map((c) => `${c.name} ${c.email}`),
    }));

import { Application, Interview, JobMeta, JobResult, stage } from './schema.ts';
import * as db from './store.ts';

/** Lo necesario de cada vacante para métricas, patrones, correos y ofertas. */
export async function jobSummaries(id: string) {
  const out = [];
  for (const j of (await db.list(db.dir(id, 'jobs'))).filter((x) => db.SAFE.test(x))) {
    const m = JobMeta.safeParse(await db.read(db.dir(id, 'jobs', j, 'job.yml')));
    if (!m.success) continue;
    const rd = async <T>(f: string, p: { safeParse: (v: unknown) => { success: boolean; data?: T } }) => {
      const r = p.safeParse(await db.read(db.dir(id, 'jobs', j, f)));
      return r.success ? r.data! : null;
    };
    out.push({
      id: j,
      meta: m.data,
      app: await rd('application.json', Application),
      analysis: await rd('analysis.json', JobResult),
      interview: await rd('interview.json', Interview),
    });
  }
  return out;
}
type S = Awaited<ReturnType<typeof jobSummaries>>[number];
const RESPONSE = new Set(['email_in', 'step', 'interview', 'closed']);
const days = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 864e5;
const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b),
    i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

/** Métricas descriptivas. Con pocos casos no prueban nada; la interfaz lo dice. */
export function metrics(list: S[]) {
  const applied = list.filter((x) => x.app?.appliedAt),
    firstResp = (x: S) =>
      x
        .app!.events.filter(
          (e) =>
            RESPONSE.has(e.type) &&
            e.at > x.app!.appliedAt &&
            !(e.type === 'closed' && x.app!.closed?.reason === 'no_response'),
        )
        .map((e) => e.at)
        .sort()[0];
  const responded = applied.filter((x) => firstResp(x));
  const interviewed = applied.filter(
    (x) =>
      x.app!.events.some((e) => e.type === 'interview') ||
      x.app!.current >= 2 ||
      (x.interview?.debriefs.length ?? 0) > 0,
  );
  const offers = applied.filter(
    (x) => stage(x.app) === 'offer' || ['accepted', 'declined'].includes(x.app!.closed?.reason ?? ''),
  );
  const funnel = [
    ['saved', list.length],
    ['applied', applied.length],
    ['responded', responded.length],
    ['interview', interviewed.length],
    ['offer', offers.length],
  ] as const;
  const channels = new Map<string, { applied: number; responded: number }>();
  for (const x of applied) {
    const c = x.app!.channel || '—',
      v = channels.get(c) ?? { applied: 0, responded: 0 };
    v.applied++;
    if (firstResp(x)) v.responded++;
    channels.set(c, v);
  }
  const reasons = new Map<string, number>();
  for (const x of list)
    if (x.app?.closed) reasons.set(x.app.closed.reason, (reasons.get(x.app.closed.reason) ?? 0) + 1);
  const weeks: { week: string; count: number }[] = [];
  const monday = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  };
  const now = monday(new Date());
  for (let i = 11; i >= 0; i--) {
    const w = new Date(now);
    w.setDate(w.getDate() - i * 7);
    const end = new Date(w);
    end.setDate(end.getDate() + 7);
    weeks.push({
      week: w.toISOString().slice(0, 10),
      count: applied.filter((x) => {
        const a = new Date(x.app!.appliedAt);
        return a >= w && a < end;
      }).length,
    });
  }
  return {
    funnel: funnel.map(([k, v]) => ({ key: k, value: v })),
    channels: [...channels].map(([channel, v]) => ({ channel, ...v })).sort((a, b) => b.applied - a.applied),
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    weeks,
    responseDays: median(responded.map((x) => days(x.app!.appliedAt, firstResp(x)!))),
    closed: list.filter((x) => x.app?.closed).length,
  };
}

/** Resumen sin texto completo de vacantes, para que la IA busque patrones o compare ofertas. */
export const forPatterns = (list: S[]) =>
  list
    .filter((x) => x.app?.appliedAt)
    .map((x) => ({
      id: x.id,
      puesto: x.meta.title,
      empresa: x.meta.company,
      canal: x.app!.channel,
      enviada: x.app!.appliedAt.slice(0, 10),
      etapa: stage(x.app),
      paso: x.app!.steps[x.app!.current]?.name,
      cierre: x.app!.closed
        ? {
            motivo: x.app!.closed.reason,
            cuando: x.app!.closed.at,
            horas_desde_envio: Math.round(days(x.app!.appliedAt, x.app!.closed.at) * 24),
            nota: x.app!.closed.note,
          }
        : null,
      requisitos_sin_evidencia:
        x.analysis?.requirements
          .filter((r) => r.kind === 'essential' && r.status === 'missing')
          .map((r) => r.text) ?? [],
      recomendacion: x.analysis?.decision.value ?? '',
      mejorar_en_entrevistas:
        x.interview?.debriefs.flatMap((d) => d.result.improve.map((i) => i.point)) ?? [],
      historial: x.app!.events.slice(-8).map((e) => `${e.at.slice(0, 10)} ${e.type}: ${e.text}`),
    }));
export const forOffers = (list: S[]) =>
  list
    .filter((x) => x.interview?.offerDetails || x.interview?.offer)
    .map((x) => ({
      id: x.id,
      puesto: x.meta.title,
      empresa: x.meta.company,
      oferta: x.interview!.offerDetails,
      oferta_texto: x.interview!.offer,
      modalidad_vacante: x.analysis?.remote ?? null,
    }));
export const forMail = (list: S[]) =>
  list
    .filter((x) => x.app?.appliedAt && !x.app.closed)
    .map((x) => ({
      id: x.id,
      puesto: x.meta.title,
      empresa: x.meta.company,
      paso: x.app!.steps[x.app!.current]?.name,
      enviada: x.app!.appliedAt.slice(0, 10),
      contactos: x.app!.contacts.map((c) => `${c.name} ${c.email}`),
    }));

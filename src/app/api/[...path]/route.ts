import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { checkFile } from '../../../lib/check.ts';
import { at } from '../../../lib/edit.ts';
import { docxText, htmlPdf, makeDocx, makePdf, pdfText, readUpload, UserError } from '../../../lib/files.ts';
import { atsCompare, atsRead } from '../../../lib/ats.ts';
import {
  commit,
  createDoc,
  isDocId,
  listDocs,
  readDoc,
  readVersion,
  renameDoc,
  restore,
  saveDoc,
  trashDoc,
  versions,
} from '../../../lib/docs.ts';
import { Letter, letterDocx, letterMarkdown, letterPage, letterTexts } from '../../../lib/letter.ts';
import {
  buildCv,
  checkClaim,
  diffProfile,
  ensureIds,
  evidence,
  profileIssues,
} from '../../../lib/profile.ts';
import { cvMarkdown } from '../../../lib/render.ts';
import {
  Application,
  Company,
  Config,
  Growth,
  SavedSearch,
  Story,
  Cv,
  Goals,
  Interview,
  JobMeta,
  JobResult,
  MessagesResult,
  Profile,
  Salary,
  stage,
  type Issue,
} from '../../../lib/schema.ts';
import * as db from '../../../lib/store.ts';
import {
  AuthError,
  checkToken,
  decide,
  listInbox,
  mcpPath,
  proposalStatus,
  propose,
} from '../../../lib/inbox.ts';
import { unknownNumbers } from '../../../lib/salary.ts';
import { z } from 'zod';
import { addEvent, events, ics } from '../../../lib/calendar.ts';
import { backupFile, backupNow, exportZip, importZip, listBackups } from '../../../lib/backup.ts';
import { chat, chatHistory, clearChat, clearCoach, coach, coachHistory } from '../../../lib/chat.ts';
import { fetchPosting } from '../../../lib/fetchjob.ts';
import { marketOf } from '../../../lib/markets.ts';
import { checkCompany, readSearches } from '../../../lib/monitor.ts';
import { detectAi, runAi, runMail } from '../../../lib/providers.ts';
import { forMail, forOffers, forPatterns, jobSummaries, metrics } from '../../../lib/metrics.ts';
import { buildPrompt, isTask, parseResult, TASKS, type Task, type TaskContext } from '../../../lib/tasks.ts';

export const dynamic = 'force-dynamic';
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown; charset=utf-8',
};
const FILE = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
const notFound = () => Response.json({ error: 'Not found' }, { status: 404 });

/** Solo este equipo y esta página: bloquea otros sitios web y DNS rebinding. */
function allowed(req: Request) {
  const host = req.headers.get('host') ?? '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  const origin = req.headers.get('origin'),
    site = req.headers.get('sec-fetch-site');
  if (origin && origin !== `http://${host}`) return false;
  return !site || site === 'same-origin' || (site === 'none' && req.method === 'GET');
}

type Person = Awaited<ReturnType<typeof load>>;
async function load(id: string) {
  const config = await db.read(db.dir(id, 'config.yml'));
  if (!config) throw new UserError('La persona no existe / Person not found');
  const cv = await db.read(db.dir(id, 'cv-general.json'));
  return {
    config: Config.parse(config),
    profile: ensureIds(Profile.parse((await db.read(db.dir(id, 'profile.yml'))) ?? {})),
    goals: Goals.parse((await db.read(db.dir(id, 'goals.yml'))) ?? {}),
    cv: cv ? Cv.parse(cv) : null,
  };
}
async function loadJob(id: string, job: string) {
  if (!db.SAFE.test(job)) throw new UserError('Vacante no válida / Invalid job');
  const base = db.dir(id, 'jobs', job),
    meta = await db.read(path.join(base, 'job.yml'));
  if (!meta) throw new UserError('La vacante no existe / Job not found');
  const opt = async <T>(f: string, p: { parse: (v: unknown) => T }) => {
    const v = await db.read(path.join(base, f));
    return v ? p.parse(v) : null;
  };
  return {
    id: job,
    base,
    meta: JobMeta.parse(meta),
    text: (await db.readText(path.join(base, 'job.md'))) ?? '',
    analysis: await opt('analysis.json', JobResult),
    cv: await opt('cv.json', Cv),
    messages: await opt('messages.json', MessagesResult),
    application: await opt('application.json', Application),
    interview: await opt('interview.json', Interview),
    exports: await db.list(path.join(base, 'exports')),
  };
}
type Job = Awaited<ReturnType<typeof loadJob>>;

function jobIssues(a: JobResult, ev: Map<string, string>): Issue[] {
  const out: Issue[] = [];
  for (const r of a.requirements)
    if (
      (r.status === 'meets' || r.status === 'partial') &&
      (!r.evidence.length || r.evidence.some((e) => !ev.has(e)))
    )
      out.push({
        level: 'warn',
        es: `"${r.text}": la IA dice que cumple pero no cita evidencia válida.`,
        en: `"${r.text}": the AI says it is met but cites no valid evidence.`,
      });
  return out;
}

/** Qué fuente parece una copia de LinkedIn: la última marcada así, o un PDF de LinkedIn importado como CV. */
async function guessLinkedin(id: string): Promise<string> {
  const names = await db.list(db.dir(id, 'sources'));
  const tagged = names.filter((n) => n.startsWith('linkedin')).pop();
  if (tagged) return tagged;
  for (const n of [...names].reverse()) {
    const t = (await db.readText(db.dir(id, 'sources', n))) ?? '';
    if (/linkedin\.com\/in\//i.test(t) && /(Aptitudes principales|Top Skills|Extracto|Summary)/.test(t))
      return n;
  }
  return '';
}

async function handle(req: Request, parts: string[]): Promise<Response> {
  const m = req.method;
  // API para agentes: solo proponer vacantes y ver su estado. Nunca lee perfiles.
  if (parts[0] === 'agent' && parts[1] === 'inbox') {
    await checkToken(req);
    if (m === 'POST' && !parts[2]) return Response.json(await propose(await req.json()), { status: 201 });
    if (m === 'GET' && parts[2]) return Response.json(await proposalStatus(parts[2]));
    return notFound();
  }
  // Datos de todas las personas: exportar, importar y copias.
  if (parts[0] === 'data') {
    const zip = (data: Uint8Array, name: string) =>
      new Response(Buffer.from(data), {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': `attachment; filename="${name}"`,
        },
      });
    if (m === 'GET' && parts[1] === 'export') {
      const only = new URL(req.url).searchParams.get('person') ?? undefined;
      if (only && !db.SAFE.test(only)) throw new UserError('Persona no válida');
      return zip(await exportZip(only), `cvmaker-${only ?? 'todo'}-${db.stamp().slice(0, 8)}.zip`);
    }
    if (m === 'POST' && parts[1] === 'import') {
      const f = (await req.formData()).get('file');
      if (!(f instanceof File)) throw new UserError('Falta el archivo / Missing file');
      return Response.json(await importZip(new Uint8Array(await f.arrayBuffer())));
    }
    if (m === 'GET' && parts[1] === 'backups' && parts[2])
      return zip(new Uint8Array(await readFile(backupFile(parts[2]))), parts[2]);
    if (m === 'GET' && parts[1] === 'backups') return Response.json(await listBackups());
    if (m === 'POST' && parts[1] === 'backups') return Response.json({ name: await backupNow() });
    return notFound();
  }
  if (parts[0] !== 'people') return notFound();
  const id = parts[1];
  if (!id) {
    if (m === 'POST') {
      const config = Config.parse(await req.json()),
        person = await db.createPerson(config.name);
      await db.write(db.dir(person, 'config.yml'), config);
      return Response.json({ id: person });
    }
    const out = [];
    for (const p of await db.people()) {
      const c = Config.safeParse(await db.read(db.dir(p, 'config.yml')));
      if (c.success) out.push({ id: p, name: c.data.name });
    }
    return Response.json(out);
  }
  const d = await load(id);
  if (parts[2] === 'inbox') {
    if (m === 'POST' && parts[3] && parts[4]) return Response.json(await decide(id, parts[3], parts[4]));
    return Response.json(await listInbox(id));
  }
  if (parts[2] === 'chat') {
    const scope = parts[3] ?? '';
    if (m === 'GET') return Response.json(await chatHistory(id, scope));
    if (m === 'DELETE') {
      await clearChat(id, scope);
      return Response.json({ ok: true });
    }
    const body = await req.json();
    return Response.json(
      await chat(
        id,
        d,
        scope,
        String(body.message ?? ''),
        String(body.provider ?? ''),
        String(body.model ?? ''),
        req.signal,
      ),
    );
  }
  if (parts[2] === 'ai') {
    if (m === 'POST' && parts[3] === 'test') {
      const body = await req.json(),
        t0 = Date.now();
      const raw = await runAi(
        String(body.provider ?? ''),
        'Responda únicamente con este JSON: {"ok": true}',
        { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
        { model: String(body.model ?? ''), signal: req.signal },
      );
      return Response.json({
        ok: /"ok"\s*:\s*true/.test(raw),
        ms: Date.now() - t0,
        sample: raw.slice(0, 200),
      });
    }
    return Response.json(await detectAi(parts[3] === 'refresh'));
  }
  if (parts[2] === 'agent') {
    const token = await db.agentToken(m === 'POST' && parts[3] === 'renew');
    return Response.json({ token, mcp: mcpPath(), url: `http://${req.headers.get('host')}/api/agent/inbox` });
  }
  if (parts[2] === 'calendar') {
    if (m === 'POST') {
      await addEvent(id, await req.json());
      return Response.json({ ok: true });
    }
    const list = await events(id);
    if (parts[3] === 'cvmaker.ics')
      return new Response(ics(list.filter((e) => !parts[4] || e.id === parts[4])), {
        headers: {
          'content-type': 'text/calendar; charset=utf-8',
          'content-disposition': 'attachment; filename="cvmaker.ics"',
        },
      });
    return Response.json(list);
  }
  if (parts[2] === 'metrics') return Response.json(metrics(await jobSummaries(id)));
  if (parts[2] === 'mail-apply' && m === 'POST') {
    // Aplicar un correo detectado: queda en el historial y, si la persona lo confirma, avanza o cierra.
    const b = await req.json(),
      j = String(b.jobId ?? '');
    if (!db.SAFE.test(j)) throw new UserError('Vacante no válida / Invalid job');
    const file = db.dir(id, 'jobs', j, 'application.json'),
      a = Application.parse(await db.read(file)),
      at = new Date().toISOString();
    a.events.push({
      id: Math.random().toString(36).slice(2, 10),
      at,
      type: 'email_in',
      text: String(b.summary ?? '').slice(0, 500),
    });
    if (b.action === 'advance' && a.steps[a.current + 1] && !a.closed) {
      a.current++;
      a.steps[a.current].doneAt = at;
      a.events.push({
        id: Math.random().toString(36).slice(2, 10),
        at,
        type: 'step',
        text: `Pasó a ${a.steps[a.current].name}`,
      });
    }
    if (b.action === 'close' && !a.closed) {
      const reason = Application.shape.closed.unwrap().unwrap().shape.reason.safeParse(b.reason);
      a.closed = {
        reason: reason.success ? reason.data : 'rejected',
        at,
        note: String(b.summary ?? '').slice(0, 300),
      };
      a.events.push({ id: Math.random().toString(36).slice(2, 10), at, type: 'closed', text: a.closed.note });
    }
    await db.write(file, a);
    return Response.json({ ok: true });
  }
  if (parts[2] === 'docs') return docsRoute(req, d, id, parts.slice(3));
  if (parts[2] === 'stories' || parts[2] === 'growth') {
    const file = db.dir(id, `${parts[2]}.yml`),
      schema = parts[2] === 'stories' ? Story.array() : Growth.array();
    if (m === 'PUT') {
      await db.write(file, schema.parse(await req.json()));
      return Response.json({ ok: true });
    }
    const r = schema.safeParse((await db.read(file)) ?? []);
    return Response.json(r.success ? r.data : []);
  }
  if (parts[2] === 'coach' && parts[3]) {
    if (m === 'GET') return Response.json(await coachHistory(id, parts[3]));
    if (m === 'DELETE') {
      await clearCoach(id, parts[3]);
      return Response.json({ ok: true });
    }
    const b = await req.json();
    return Response.json(
      await coach(
        id,
        d,
        parts[3],
        String(b.message ?? ''),
        String(b.provider ?? ''),
        String(b.model ?? ''),
        req.signal,
      ),
    );
  }
  if (parts[2] === 'searches') {
    if (m === 'PUT') {
      await db.write(db.dir(id, 'searches.yml'), SavedSearch.array().parse(await req.json()));
      return Response.json({ ok: true });
    }
    return Response.json(await readSearches(id));
  }
  if (parts[2] === 'fetch-job' && m === 'POST')
    return Response.json(await fetchPosting(String((await req.json()).url ?? '')));
  if (parts[2] === 'companies') {
    const slug = parts[3];
    if (m === 'PUT' && slug && db.SAFE.test(slug)) {
      // Lo que vigila el monitor (vistas, última revisión) lo maneja el servidor, no el formulario.
      const prev = Company.safeParse(await db.read(db.dir(id, 'companies', `${slug}.yml`))),
        body = Company.parse(await req.json());
      await db.write(
        db.dir(id, 'companies', `${slug}.yml`),
        prev.success
          ? {
              ...body,
              seen: prev.data.seen,
              lastChecked: prev.data.lastChecked,
              lastCount: prev.data.lastCount,
              lastError: prev.data.lastError,
            }
          : body,
      );
      return Response.json({ ok: true });
    }
    if (m === 'POST' && slug && db.SAFE.test(slug) && parts[4] === 'check')
      return Response.json(await checkCompany(id, slug));
    if (m === 'DELETE' && slug && db.SAFE.test(slug)) {
      await db.remove(db.dir(id, 'companies', `${slug}.yml`));
      return Response.json({ ok: true });
    }
    const out: Record<string, unknown> = {};
    for (const f of (await db.list(db.dir(id, 'companies'))).filter((x) => x.endsWith('.yml'))) {
      const c = Company.safeParse(await db.read(db.dir(id, 'companies', f)));
      if (c.success) out[f.slice(0, -4)] = c.data;
    }
    return Response.json(out);
  }
  if (parts[2] === 'jobs') {
    if (!parts[3]) {
      if (m === 'POST') {
        const body = await req.json(),
          text = String(body.text ?? '').trim();
        if (text.length < 80)
          throw new UserError('Pegue el texto completo de la vacante / Paste the full job description');
        const meta = JobMeta.parse({
          title: body.title ?? '',
          company: body.company ?? '',
          url: String(body.url ?? '').trim(),
          created: new Date().toISOString(),
        });
        if (meta.url && !/^https?:\/\//.test(meta.url))
          throw new UserError('El enlace debe empezar con https:// / The link must start with https://');
        const job = await db.createDir(
          db.dir(id, 'jobs'),
          `${meta.created.slice(0, 7)}-${db.slug(meta.company || meta.title, 30) || 'vacante'}`,
        );
        await db.write(db.dir(id, 'jobs', job, 'job.md'), text);
        await db.write(db.dir(id, 'jobs', job, 'job.yml'), meta);
        return Response.json({ id: job });
      }
      const jobs = [];
      for (const j of (await db.list(db.dir(id, 'jobs'))).filter((x) => db.SAFE.test(x))) {
        try {
          const x = await loadJob(id, j),
            ess = x.analysis?.requirements.filter((r) => r.kind === 'essential') ?? [];
          const a = x.application,
            last = a?.events.at(-1)?.at ?? x.meta.created;
          jobs.push({
            id: j,
            ...x.meta,
            decision: x.analysis?.decision.value ?? null,
            hasCv: !!x.cv,
            count: Object.fromEntries(
              (['meets', 'partial', 'missing', 'unknown'] as const).map((k) => [
                k,
                ess.filter((r) => r.status === k).length,
              ]),
            ),
            stage: stage(a),
            step: a?.steps[a.current]?.name ?? '',
            next: a?.next ?? { text: '', date: '' },
            appliedAt: a?.appliedAt ?? '',
            lastAt: last,
            closed: a?.closed?.reason ?? '',
          });
        } catch {
          /* carpeta incompleta: se ignora */
        }
      }
      return Response.json(jobs.sort((a, b) => b.created.localeCompare(a.created)));
    }
    const job = await loadJob(id, parts[3]);
    return scoped(req, d, id, job, parts[4], parts[5]);
  }
  return scoped(req, d, id, null, parts[2], parts[3]);
}

/** Lo que se repite para la persona y para cada vacante: CV, tareas de IA y archivos. */
/** Un documento de la biblioteca se trata como el CV de la persona, con su propia carpeta. */
type Override = {
  base: string;
  cv: Cv;
  name: string;
  save: (v: unknown) => Promise<void>;
  exported: (file: string) => Promise<unknown>;
};
async function scoped(
  req: Request,
  d0: Person,
  id: string,
  job: Job | null,
  what = '',
  arg = '',
  o?: Override,
): Promise<Response> {
  const d = o ? { ...d0, cv: o.cv } : d0;
  const m = req.method,
    base = o ? o.base : job ? job.base : db.dir(id),
    cvFile = path.join(base, job ? 'cv.json' : 'cv-general.json');
  const ev = evidence(d.profile);
  if (m === 'GET' && !what) {
    if (job)
      return Response.json({
        ...job,
        base: undefined,
        issues: job.analysis ? jobIssues(job.analysis, ev) : [],
      });
    return Response.json({
      ...d,
      issues: profileIssues(d.profile),
      sources: await db.list(db.dir(id, 'sources')),
      career: await db.read(db.dir(id, 'career.json')),
      linkedin: await db.read(db.dir(id, 'linkedin.json')),
      salary: Salary.parse((await db.read(db.dir(id, 'salary.yml'))) ?? {}),
      salaryAdvice: await db.read(db.dir(id, 'salary-advice.json')),
      patterns: await db.read(db.dir(id, 'patterns.json')),
      explore: await db.read(db.dir(id, 'explore.json')),
      linkedinSource: await guessLinkedin(id),
    });
  }
  if (m === 'GET' && what === 'file' && FILE.test(arg)) {
    const ext = arg.split('.').pop() ?? '';
    return new Response(await readFile(path.join(base, 'exports', arg)), {
      headers: {
        'content-type': TYPES[ext] ?? 'application/octet-stream',
        'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(arg.replace(/-\d{8}-\d{6}-\d{3}(?=\.)/, ''))}`,
      },
    });
  }
  if (m === 'PUT') {
    const body = await req.json();
    if (what === 'cv') {
      if (o) await o.save(body);
      else await db.write(cvFile, Cv.parse(body));
      return Response.json({ ok: true });
    }
    if (job) {
      if (what === 'interview') {
        await db.write(path.join(base, 'interview.json'), Interview.parse(body));
        return Response.json({ ok: true });
      }
      if (what === 'application') {
        await db.write(path.join(base, 'application.json'), Application.parse(body));
        return Response.json({ ok: true });
      }
      if (what !== 'meta') return notFound();
      await db.write(
        path.join(base, 'job.yml'),
        JobMeta.parse({ ...job.meta, title: body.title, company: body.company, url: body.url }),
      );
      return Response.json({ ok: true });
    }
    if (what === 'config') await db.write(db.dir(id, 'config.yml'), Config.parse(body));
    else if (what === 'goals') await db.write(db.dir(id, 'goals.yml'), Goals.parse(body));
    else if (what === 'salary') await db.write(db.dir(id, 'salary.yml'), Salary.parse(body));
    else if (what === 'linkedin-done') {
      const cur = (await db.read(db.dir(id, 'linkedin.json'))) as Record<string, unknown> | null;
      if (cur)
        await db.write(db.dir(id, 'linkedin.json'), {
          ...cur,
          done: (Array.isArray(body.done) ? body.done : []).map(String).slice(0, 100),
        });
    } else if (what === 'profile') {
      const profile = ensureIds(Profile.parse(body)),
        file = db.dir(id, 'profile.yml');
      await db.backup(file, body.replace ? 0 : 10);
      await db.write(file, profile);
      return Response.json({ profile, issues: profileIssues(profile) });
    } else return notFound();
    return Response.json({ ok: true });
  }
  if (m === 'DELETE' && job && !what) {
    await db.trash(id, base);
    return Response.json({ ok: true });
  }
  if (m !== 'POST') return notFound();

  if (what === 'extract') {
    // Leer el texto de un archivo (transcripción, correo) sin guardarlo.
    const file = (await req.formData()).get('file');
    if (!(file instanceof File) || file.size > 20e6)
      throw new UserError('Archivo no válido (máx. 20 MB) / Invalid file (max 20 MB)');
    const name = file.name.toLowerCase(),
      data = new Uint8Array(await file.arrayBuffer());
    const text = /\.(vtt|srt)$/.test(name) ? new TextDecoder().decode(data) : await readUpload(name, data);
    return Response.json({
      text:
        name.endsWith('.vtt') || name.endsWith('.srt')
          ? text
              .replace(/^WEBVTT.*$/gm, '')
              .replace(/^NOTE\b.*$/gm, '')
              .replace(/^\d+\s*$/gm, '')
              .replace(/^[\d:.,]+ --> [\d:.,]+.*$/gm, '')
              .replace(/\n{3,}/g, '\n\n')
              .trim()
          : text,
    });
  }
  if (what === 'source' && !job) {
    if (arg === 'delete') {
      const { name } = await req.json();
      if (!FILE.test(name)) throw new UserError('Archivo no válido / Invalid file');
      await db.remove(db.dir(id, 'sources', name));
    } else {
      const form = await req.formData(),
        kind = form.get('kind') === 'linkedin' ? 'linkedin' : 'cv',
        file = form.get('file');
      if (file instanceof File && file.size > 50e6) throw new UserError('Máximo 50 MB / 50 MB maximum');
      const text =
        file instanceof File
          ? await readUpload(file.name, new Uint8Array(await file.arrayBuffer()))
          : String(form.get('text') ?? '').trim();
      if (text.length < 30) throw new UserError('El texto es muy corto / The text is too short');
      await db.write(
        db.dir(
          id,
          'sources',
          `${file instanceof File && file.name.toLowerCase().endsWith('.zip') ? 'linkedin' : kind}-${db.stamp()}.md`,
        ),
        text,
      );
    }
    return Response.json({ sources: await db.list(db.dir(id, 'sources')) });
  }
  if (what === 'cv-create') {
    const body = await req.json().catch(() => ({})),
      eu = !!marketOf(d.config.market).europe;
    const language =
      body.language === 'en' || body.language === 'es'
        ? body.language
        : (d.cv?.language ?? d.config.cvLanguage);
    // Base: el CV de la biblioteca que eligió la persona, o el general; si cambia el idioma, se arma desde el perfil.
    const from =
      job && isDocId(String(body.from ?? '')) ? await readDoc(id, String(body.from)).catch(() => null) : null;
    const src = from && from.meta.kind === 'cv' ? (from.doc as Cv) : d.cv;
    const cv =
      job && src && src.language === language
        ? { ...structuredClone(src), changes: [] }
        : buildCv(d.profile, {
            language,
            template: d.cv?.template ?? (eu ? 'europe' : 'harvard'),
            paper: d.cv?.paper ?? (eu ? 'A4' : 'Letter'),
          });
    await db.backup(cvFile);
    await db.write(cvFile, cv);
    return Response.json({ cv });
  }
  if ((what === 'task' || what === 'run' || what === 'result') && isTask(arg, !!job)) {
    const task = arg as Task,
      body = await req.json().catch(() => ({}));
    let raw: string | null;
    if (what === 'result') {
      raw = body.text || (await db.readText(path.join(base, 'results', `${task}.json`)));
      if (body.text) await db.write(path.join(base, 'results', `${task}.json`), body.text);
    } else {
      const all = await db.list(db.dir(id, 'sources')),
        pick = String(body.source ?? '');
      // LinkedIn: la fuente que la persona eligió como copia de su LinkedIn, o ninguna.
      const names = task === 'linkedin' ? (FILE.test(pick) && all.includes(pick) ? [pick] : []) : all;
      if (task === 'import' && !names.length)
        throw new UserError('Primero agregue el CV o LinkedIn / Add a CV or LinkedIn first');
      const cv = job ? job.cv : d.cv;
      if ((task === 'cv' || task === 'tailor') && !cv)
        throw new UserError('Primero cree el CV / Create the CV first');
      if ((task === 'tailor' || task === 'messages') && !job?.analysis)
        throw new UserError('Primero analice la vacante / Analyze the job first');
      if (task === 'email' && String(body.email ?? '').trim().length < 20)
        throw new UserError('Pegue el correo completo / Paste the full email');
      if (
        task === 'mock' &&
        !(
          Array.isArray(body.items) &&
          body.items.some((x: { answer?: string }) => String(x.answer ?? '').trim().length > 10)
        )
      )
        throw new UserError('Responda al menos una pregunta / Answer at least one question');
      if (task === 'answer' && String(body.answer ?? '').trim().length < 20)
        throw new UserError('Escriba su respuesta primero / Write your answer first');
      if (task === 'process' && String(body.told ?? '').trim().length < 10)
        throw new UserError(
          'Escriba lo que le dijeron del proceso / Write what they told you about the process',
        );
      if (task === 'debrief') {
        if (String(body.transcript ?? '').trim().length < 200)
          throw new UserError('Pegue la transcripción completa / Paste the full transcript');
        await db.write(
          path.join(base, 'transcripts', `${db.stamp()}.txt`),
          String(body.transcript).slice(0, 500000),
        );
      }
      const sources = await Promise.all(
        (task === 'linkedin' || task === 'import' ? names : []).map(async (name) => ({
          name,
          text: (await db.readText(db.dir(id, 'sources', name))) ?? '',
        })),
      );
      const ctx: TaskContext = {
        ...d,
        cv,
        sources,
        job: job
          ? {
              meta: job.meta,
              text: job.text,
              analysis: job.analysis,
              target: job.analysis?.language,
              questions: String(body.questions ?? ''),
              application: job.application,
              email: String(body.email ?? ''),
              purpose: String(body.purpose ?? ''),
              notes: String(body.notes ?? ''),
              stage: String(body.stage ?? ''),
              context: String(body.context ?? ''),
              question: String(body.question ?? ''),
              answer: String(body.answer ?? ''),
              told: String(body.told ?? '').slice(0, 20000),
              transcript: String(body.transcript ?? '').slice(0, 120000),
              mock: (Array.isArray(body.items) ? body.items : [])
                .slice(0, 30)
                .map((x: { question?: unknown; answer?: unknown; seconds?: unknown }) => ({
                  question: String(x.question ?? '').slice(0, 500),
                  answer: String(x.answer ?? '').slice(0, 6000),
                  seconds: Number(x.seconds) || 0,
                })),
            }
          : undefined,
        salary: Salary.parse((await db.read(db.dir(id, 'salary.yml'))) ?? {}),
        extra: String(body.extra ?? ''),
      };
      if (task === 'patterns' || task === 'offers' || task === 'mail') {
        const all = await jobSummaries(id);
        ctx.summary =
          task === 'patterns' ? forPatterns(all) : task === 'offers' ? forOffers(all) : forMail(all);
        ctx.mails = String(body.mails ?? '').slice(0, 60000);
      }
      if (task === 'mail' && !body.connector && String(body.mails ?? '').trim().length < 30)
        throw new UserError('Pegue al menos un correo / Paste at least one email');
      if (task === 'mail' && body.connector)
        ctx.extra = `Busque en el correo de la persona (con sus herramientas de Gmail u Outlook) los mensajes de los últimos ${Math.min(60, Number(body.days) || 14)} días sobre estas postulaciones o de reclutadores. Solo lea: no envíe, no borre, no etiquete nada.`;
      if (task === 'interview')
        ctx.stories = Story.array()
          .catch([])
          .parse((await db.read(db.dir(id, 'stories.yml'))) ?? [])
          .map((x) => ({ title: x.title, situation: x.situation, action: x.action, result: x.result }));
      if (task === 'company') {
        const slug = String(body.company ?? ''),
          rec = db.SAFE.test(slug) ? await db.read(db.dir(id, 'companies', `${slug}.yml`)) : null;
        if (!rec) throw new UserError('Empresa no encontrada / Company not found');
        const { seen: _, ...record } = Company.parse(rec),
          jobs = [];
        for (const j of (await db.list(db.dir(id, 'jobs'))).filter((x) => db.SAFE.test(x))) {
          const mm = JobMeta.safeParse(await db.read(db.dir(id, 'jobs', j, 'job.yml')));
          if (mm.success && db.slug(mm.data.company) === slug)
            jobs.push({
              title: mm.data.title,
              text: (await db.readText(db.dir(id, 'jobs', j, 'job.md'))) ?? '',
            });
        }
        ctx.company = { record, jobs: jobs.slice(0, 5) };
      }
      const feedback = (Array.isArray(body.feedback) ? body.feedback : [])
        .map((x: unknown) => String(x).trim().slice(0, 2000))
        .filter(Boolean)
        .slice(-10);
      if (feedback.length)
        ctx.refine = {
          feedback,
          previous: (await db.readText(path.join(base, 'results', `${task}.json`))) ?? '',
        };
      const prompt = buildPrompt(task, ctx),
        rel = path
          .relative(path.dirname(path.dirname(db.dir(id))), base)
          .split(path.sep)
          .join('/');
      await db.remove(path.join(base, 'results', `${task}.json`));
      await db.write(path.join(base, 'tasks', `${task}.md`), prompt);
      if (what === 'task')
        return Response.json({ prompt, command: `Haga la tarea data/${rel}/tasks/${task}.md` });
      // Conexión directa: el programa de IA instalado responde y se valida igual que una respuesta pegada.
      raw =
        task === 'mail' && body.connector
          ? await runMail(prompt, z.toJSONSchema(TASKS.mail, { io: 'input' }) as object, {
              model: String(body.model ?? ''),
              signal: req.signal,
            })
          : await runAi(
              String(body.provider ?? ''),
              prompt,
              z.toJSONSchema(TASKS[task], { io: 'input' }) as object,
              { model: String(body.model ?? ''), signal: req.signal },
            );
      await db.write(path.join(base, 'results', `${task}.json`), raw);
    }
    if (!raw)
      throw new UserError(
        'El agente todavía no ha guardado el resultado / The agent has not saved the result yet',
      );
    const ok = <T>(f: () => T): T => {
      try {
        return f();
      } catch (e) {
        throw new UserError((e as Error).message);
      }
    };
    if (task === 'import') {
      const r = ok(() => parseResult('import', raw)),
        profile = ensureIds(r.profile);
      return Response.json({ ...r, profile, diff: diffProfile(d.profile, profile) });
    }
    if (task === 'career') {
      const r = ok(() => parseResult('career', raw));
      await db.write(db.dir(id, 'career.json'), r);
      return Response.json(r);
    }
    if (task === 'patterns') {
      const r = ok(() => parseResult('patterns', raw));
      await db.write(db.dir(id, 'patterns.json'), r);
      return Response.json(r);
    }
    if (task === 'offers') return Response.json(ok(() => parseResult('offers', raw)));
    if (task === 'mail') {
      const r = ok(() => parseResult('mail', raw)),
        ids = new Set((await jobSummaries(id)).map((x) => x.id));
      r.emails.forEach((e) => {
        if (!ids.has(e.jobId)) e.jobId = '';
      });
      return Response.json(r);
    }
    if (task === 'explore') {
      const r = ok(() => parseResult('explore', raw));
      r.roles.forEach((x) => {
        x.evidence = x.evidence.filter((e) => ev.has(e));
      });
      await db.write(db.dir(id, 'explore.json'), r);
      return Response.json(r);
    }
    if (task === 'linkedin') {
      const r = ok(() => parseResult('linkedin', raw)),
        out = {
          ...r,
          done: [],
          suggestions: r.suggestions.map((s) => ({ ...s, warnings: checkClaim(s.proposed, s.evidence, ev) })),
        };
      await db.write(db.dir(id, 'linkedin.json'), out);
      return Response.json(out);
    }
    if (task === 'job') {
      const r = ok(() => parseResult('job', raw));
      r.requirements.forEach((x, i) => {
        x.id = `r${i + 1}`;
      });
      await db.write(path.join(base, 'analysis.json'), r);
      if (!job!.meta.title || !job!.meta.company)
        await db.write(path.join(base, 'job.yml'), {
          ...job!.meta,
          title: job!.meta.title || r.title,
          company: job!.meta.company || r.company,
        });
      return Response.json({ analysis: r, issues: jobIssues(r, ev) });
    }
    if (task === 'messages') {
      const r = ok(() => parseResult('messages', raw));
      await db.write(path.join(base, 'messages.json'), r);
      return Response.json(r);
    }
    if (
      task === 'email' ||
      task === 'draft' ||
      task === 'answer' ||
      task === 'process' ||
      task === 'debrief' ||
      task === 'company' ||
      task === 'mock'
    )
      return Response.json(ok(() => parseResult(task, raw)));
    if (task === 'interview') {
      const r = ok(() => parseResult('interview', raw));
      r.questions.forEach((q, i) => {
        q.id = `q${i + 1}`;
        q.evidence = q.evidence.filter((e) => ev.has(e));
      });
      return Response.json({
        ...r,
        warnings: r.questions
          .filter((q) => q.story)
          .flatMap((q) =>
            checkClaim(q.story, q.evidence, ev)
              .filter((w) => w.includes('Cifras'))
              .map((w) => `${q.question}: ${w}`),
          ),
      });
    }
    if (task === 'salary') {
      // Ninguna cifra nueva: todo número de la respuesta debe estar en los datos enviados (o ser la conversión ×12).
      const r = ok(() => parseResult('salary', raw)),
        sal = Salary.parse((await db.read(db.dir(id, 'salary.yml'))) ?? {});
      const extra = unknownNumbers([r.summary, r.position, ...r.script.map((x) => x.say)].join(' '), sal);
      const out = {
        ...r,
        warnings: extra.length
          ? [`Cifras que no están en sus datos / Numbers not in your data: ${extra.join(', ')}`]
          : [],
      };
      await db.write(db.dir(id, 'salary-advice.json'), out);
      return Response.json(out);
    }
    const r = ok(() => parseResult(task as 'cv' | 'tailor', raw)),
      cv = job ? job.cv : d.cv;
    return Response.json({
      ...r,
      suggestions: r.suggestions.map((s) => ({
        ...s,
        warnings: [
          ...(cv && at(cv, s.path)?.get() === s.original
            ? []
            : ['El texto ya cambió / The text has changed']),
          // Traducir un título de sección o un lugar no necesita evidencia.
          ...(/\.(title|location|label)$/.test(s.path) ? [] : checkClaim(s.proposed, s.evidence, ev)),
        ],
      })),
    });
  }
  if (what === 'ats') {
    const cv = Cv.parse((await req.json()).cv),
      pdf = await makePdf(cv),
      { text } = await pdfText(pdf),
      read = atsRead(text);
    return Response.json({ text, read, checks: atsCompare(cv, read, text) });
  }
  if (what === 'preview' || what === 'export') {
    const { cv: raw, format } = await req.json(),
      cv = Cv.parse(raw);
    if (what === 'preview')
      return new Response(Buffer.from(await makePdf(cv)), { headers: { 'content-type': 'application/pdf' } });
    if (!Object.hasOwn(TYPES, format)) throw new UserError('Formato no válido / Invalid format');
    const data =
      format === 'pdf'
        ? await makePdf(cv)
        : format === 'docx'
          ? await makeDocx(cv)
          : new TextEncoder().encode(cvMarkdown(cv));
    const read =
      format === 'pdf'
        ? await pdfText(data)
        : format === 'docx'
          ? { text: await docxText(data), pages: null }
          : null;
    const s = (t: string) =>
      db
        .slug(t)
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('-');
    const file = `${[s(cv.header.name) || 'CV', job ? s(job.meta.company) : o ? s(o.name) : s(cv.header.headline), cv.language.toUpperCase(), db.stamp()].filter(Boolean).join('-')}.${format}`;
    await db.write(path.join(base, 'exports', file), data);
    await o?.exported(file);
    return Response.json({
      file,
      checks: read ? checkFile(cv, read.text, data.length, read.pages, format === 'docx') : [],
    });
  }
  return notFound();
}

/** Biblioteca: crear, listar, versiones, ramas; y para cada documento, lo mismo que el CV (editar, IA, exportar). */
async function docsRoute(req: Request, d: Person, id: string, p: string[]): Promise<Response> {
  const m = req.method,
    [doc, what = '', arg = ''] = p;
  if (!doc) {
    if (m === 'GET') return Response.json(await listDocs(id));
    const b = await req.json(),
      kind = b.kind === 'letter' ? 'letter' : 'cv',
      from = String(b.from ?? 'profile'),
      lang = b.language === 'en' ? 'en' : b.language === 'es' ? b.language : d.config.cvLanguage;
    let content: unknown,
      parent = '',
      message = 'Creado';
    if (from.startsWith('job:')) {
      const job = await loadJob(id, from.slice(4));
      if (kind === 'cv') {
        if (!job.cv) throw new UserError('Esa vacante no tiene CV adaptado / That job has no tailored CV');
        content = job.cv;
        message = `Desde el CV adaptado de ${job.meta.company || job.meta.title}`;
      } else
        content = {
          kind: 'letter',
          language: job.analysis?.language ?? lang,
          header: {
            name: d.profile.contact.name,
            contact: [d.profile.contact.location, d.profile.contact.phone, d.profile.contact.email]
              .filter(Boolean)
              .join(' | '),
          },
          date: new Date().toLocaleDateString(lang === 'es' ? 'es-CR' : 'en-US', { dateStyle: 'long' }),
          recipient: job.meta.company,
          subject: job.meta.title,
          body: job.messages?.coverLetter ?? '',
          closing: lang === 'es' ? 'Saludos cordiales,' : 'Kind regards,',
          signature: d.profile.contact.name,
        };
    } else if (isDocId(from) && from !== 'profile') {
      const src = await readDoc(id, from);
      content = src.doc;
      parent = from;
      message = `Rama de "${src.meta.name}"`;
      if (kind !== src.meta.kind)
        throw new UserError('No se puede crear una carta desde un CV / Cannot branch a letter from a CV');
    } else if (kind === 'cv')
      content = buildCv(d.profile, {
        language: lang,
        template: marketOf(d.config.market).europe ? 'europe' : 'harvard',
        paper: marketOf(d.config.market).paper,
      });
    else
      content = {
        kind: 'letter',
        language: lang,
        header: {
          name: d.profile.contact.name,
          contact: [d.profile.contact.location, d.profile.contact.phone, d.profile.contact.email]
            .filter(Boolean)
            .join(' | '),
        },
        date: new Date().toLocaleDateString(lang === 'es' ? 'es-CR' : 'en-US', { dateStyle: 'long' }),
        closing: lang === 'es' ? 'Saludos cordiales,' : 'Kind regards,',
        signature: d.profile.contact.name,
      };
    const nid = await createDoc(id, {
      name: String(b.name ?? ''),
      kind,
      doc: content,
      parent,
      job: from.startsWith('job:') ? from.slice(4) : '',
      message,
    });
    if (nid === 'general' && kind === 'cv') await db.write(db.dir(id, 'cv-general.json'), content);
    return Response.json({ id: nid });
  }
  if (!isDocId(doc)) throw new UserError('Documento no válido / Invalid document');
  const cur = await readDoc(id, doc);
  if (!what && m === 'GET') return Response.json(cur);
  if (!what && m === 'DELETE') {
    await trashDoc(id, doc);
    return Response.json({ ok: true });
  }
  if (what === 'meta' && m === 'PUT') {
    await renameDoc(id, doc, String((await req.json()).name ?? ''));
    return Response.json({ ok: true });
  }
  if (what === 'versions' && m === 'GET')
    return Response.json(arg ? await readVersion(id, doc, arg) : await versions(id, doc));
  if (what === 'commit' && m === 'POST')
    return Response.json({ id: await commit(id, doc, String((await req.json()).message ?? '')) });
  if (what === 'restore' && m === 'POST') {
    await restore(id, doc, String((await req.json()).version ?? ''));
    const r = await readDoc(id, doc);
    if (doc === 'general' && r.meta.kind === 'cv') await db.write(db.dir(id, 'cv-general.json'), r.doc);
    return Response.json(r);
  }
  if (cur.meta.kind === 'letter') {
    if (what === 'cv' && m === 'PUT') {
      await saveDoc(id, doc, Letter.parse(await req.json()));
      return Response.json({ ok: true });
    }
    if (what === 'preview' || what === 'export') {
      const { cv: raw, format } = await req.json(),
        l = Letter.parse(raw);
      if (what === 'preview')
        return new Response(Buffer.from(await htmlPdf(letterPage(l))), {
          headers: { 'content-type': 'application/pdf' },
        });
      if (!Object.hasOwn(TYPES, format)) throw new UserError('Formato no válido / Invalid format');
      const data =
        format === 'pdf'
          ? await htmlPdf(letterPage(l))
          : format === 'docx'
            ? await letterDocx(l)
            : new TextEncoder().encode(letterMarkdown(l));
      const txt =
        format === 'pdf' ? (await pdfText(data)).text : format === 'docx' ? await docxText(data) : '';
      const nt = (x: string) => x.normalize('NFKC').toLowerCase().replace(/\s+/g, ''),
        missing = format === 'md' ? [] : letterTexts(l).filter((x) => !nt(txt).includes(nt(x)));
      const file = `${db.slug(l.header.name) || 'carta'}-${db.slug(cur.meta.name)}-${db.stamp()}.${format}`;
      await db.write(path.join(cur.base, 'exports', file), data);
      await commit(id, doc, `Exportada: ${file}`);
      return Response.json({
        file,
        checks:
          format === 'md'
            ? []
            : [
                {
                  ok: !missing.length,
                  critical: true,
                  es: missing.length
                    ? `No se lee: ${missing.slice(0, 2).join(' / ')}`
                    : 'Todo el texto se puede leer',
                  en: missing.length
                    ? `Unreadable: ${missing.slice(0, 2).join(' / ')}`
                    : 'All text is readable',
                },
              ],
      });
    }
    if (what === 'file')
      return scoped(req, d, id, null, what, arg, {
        base: cur.base,
        cv: buildCv(d.profile, { language: 'es', template: 'harvard', paper: 'Letter' }),
        name: cur.meta.name,
        save: async () => {},
        exported: async () => {},
      });
    return notFound();
  }
  // El documento "general" también mantiene el archivo de siempre, que usan Inicio y las vacantes.
  const sync = async () => {
    if (doc === 'general') await db.write(db.dir(id, 'cv-general.json'), (await readDoc(id, doc)).doc);
  };
  if (what === 'restore') return notFound();
  return scoped(req, d, id, null, what, arg, {
    base: cur.base,
    cv: cur.doc as Cv,
    name: cur.meta.name,
    save: async (v) => {
      await saveDoc(id, doc, v);
      await sync();
    },
    exported: (file) => commit(id, doc, `Exportado: ${file}`),
  });
}

async function route(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (!allowed(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  try {
    return await handle(req, (await ctx.params).path);
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    if ((e as Error).name === 'ZodError' || e instanceof SyntaxError)
      return Response.json({ error: 'Datos no válidos / Invalid data' }, { status: 400 });
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return notFound();
    console.error(e);
    return Response.json(
      { error: 'Error inesperado; revise la terminal / Unexpected error; check the terminal' },
      { status: 500 },
    );
  }
}
export { route as DELETE, route as GET, route as POST, route as PUT };

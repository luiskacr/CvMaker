/**
 * Runs AI tasks in three modes that end in the same validation:
 *   task    builds the prompt and saves it to tasks/<task>.md for an agent working in the folder
 *   run     sends the prompt to an installed AI program (direct connection)
 *   result  takes an answer pasted from a chat, or the one an agent saved to results/<task>.json
 *
 * Each task has a handler (TASK_HANDLERS) with optional hooks:
 *   check    preconditions, with a message the person can act on
 *   extend   extra data for the prompt
 *   finish   post-processing of the validated answer (checks against evidence, saving)
 */
import path from 'node:path';
import { parseResult, type Task, type TaskResult } from '../../core/ai-tasks.ts';
import { at } from '../../core/cv-paths.ts';
import { forMail, forOffers, forPatterns } from '../../core/metrics.ts';
import { checkClaim, diffProfile, ensureIds, evidence, unsupportedNumbers } from '../../core/profile.ts';
import { unknownNumbers } from '../../core/salary.ts';
import type { Cv, Issue } from '../../core/schema.ts';
import { message, type MessageKey } from '../../core/i18n.ts';
import { asUserError, UserError } from '../errors.ts';
import { jobPath, listJobIds, loadJobSummaries, readJobMeta, type JobRecord } from '../storage/jobs.ts';
import { personFile, readCompany, readList, readSalary, type PersonData } from '../storage/people.ts';
import { listFiles, personPath, readText, removeFile, slug, timestamp, writeData } from '../storage/store.ts';
import {
  buildTaskPrompt,
  emptyInput,
  taskJsonSchema,
  type TaskContext,
  type TaskInput,
} from './prompt-builder.ts';
import { renderPrompt } from './prompts.ts';
import { routeFromBody, runAiRoute, runMailSearch } from './providers/index.ts';
import { marketNamesForPrompt } from '../services/markets.ts';

/** Where a task runs: the person, or one job. `base` is the folder for tasks/ and results/. */
export type TaskScope = {
  person: string;
  data: PersonData;
  job: JobRecord | null;
  /** The CV of this scope: general, tailored, or a library document. */
  cv: Cv | null;
  base: string;
};

type Body = Record<string, unknown>;
type Handler<T extends Task> = {
  check?: (body: Body, scope: TaskScope) => void;
  extend?: (ctx: TaskContext, body: Body, scope: TaskScope) => Promise<void>;
  finish?: (result: TaskResult<T>, scope: TaskScope) => Promise<unknown>;
};

const SAFE_FILE = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
const str = (v: unknown, max = 100_000) => String(v ?? '').slice(0, max);
const requireText = (value: unknown, min: number, key: MessageKey) => {
  if (String(value ?? '').trim().length < min) throw new UserError(key);
};
const requireJobAnalysis = (scope: TaskScope) => {
  if (!scope.job?.analysis) throw new UserError('errors.analyzeJobFirst');
};
const requireCv = (scope: TaskScope) => {
  if (!scope.cv) throw new UserError('errors.createCvFirst');
};
const evidenceOf = (scope: TaskScope) => evidence(scope.data.profile);

/** CV suggestions: warn if the text changed meanwhile or if a claim is not backed by evidence. */
const reviewSuggestions = async (r: TaskResult<'cv'>, scope: TaskScope) => {
  const ev = evidenceOf(scope);
  return {
    ...r,
    suggestions: r.suggestions.map((s) => ({
      ...s,
      warnings: [
        ...(scope.cv && at(scope.cv, s.path)?.get() === s.original ? [] : [message('warnings.textChanged')]),
        // Translating a section title, a place or a label needs no evidence.
        ...(/\.(title|location|label)$/.test(s.path) ? [] : checkClaim(s.proposed, s.evidence, ev)),
      ],
    })),
  };
};

const TASK_HANDLERS: { [T in Task]: Handler<T> } = {
  import: {
    async finish(r, scope) {
      const profile = ensureIds(r.profile);
      return { ...r, profile, diff: diffProfile(scope.data.profile, profile) };
    },
  },
  career: {
    async finish(r, scope) {
      await writeData(personFile(scope.person, 'career'), r);
      return r;
    },
  },
  cv: { check: (_, scope) => requireCv(scope), finish: reviewSuggestions },
  tailor: {
    check: (_, scope) => {
      requireCv(scope);
      requireJobAnalysis(scope);
    },
    finish: reviewSuggestions,
  },
  linkedin: {
    async finish(r, scope) {
      const ev = evidenceOf(scope);
      const out = {
        ...r,
        done: [],
        suggestions: r.suggestions.map((s) => ({ ...s, warnings: checkClaim(s.proposed, s.evidence, ev) })),
      };
      await writeData(personFile(scope.person, 'linkedin'), out);
      return out;
    },
  },
  explore: {
    async finish(r, scope) {
      const ev = evidenceOf(scope);
      r.roles.forEach((x) => {
        x.evidence = x.evidence.filter((e) => ev.has(e));
      });
      await writeData(personFile(scope.person, 'explore'), r);
      return r;
    },
  },
  salary: {
    async extend(ctx, _, scope) {
      ctx.salary = await readSalary(scope.person);
    },
    // No new numbers: every number in the answer must come from the person's data (or its ×12 conversion).
    async finish(r, scope) {
      const extra = unknownNumbers(
        [r.summary, r.position, ...r.script.map((x) => x.say)].join(' '),
        await readSalary(scope.person),
      );
      const out = {
        ...r,
        warnings: extra.length ? [message('warnings.salaryNumbers', { numbers: extra.join(', ') })] : [],
      };
      await writeData(personFile(scope.person, 'salaryAdvice'), out);
      return out;
    },
  },
  patterns: {
    async extend(ctx, _, scope) {
      ctx.summary = forPatterns(await loadJobSummaries(scope.person));
    },
    async finish(r, scope) {
      await writeData(personFile(scope.person, 'patterns'), r);
      return r;
    },
  },
  offers: {
    async extend(ctx, _, scope) {
      ctx.summary = forOffers(await loadJobSummaries(scope.person));
      ctx.salary = await readSalary(scope.person);
    },
  },
  mail: {
    check: (body) => {
      if (!body.connector) requireText(body.mails, 30, 'errors.pasteEmail');
    },
    async extend(ctx, body, scope) {
      ctx.summary = forMail(await loadJobSummaries(scope.person));
      if (body.connector) {
        const days = String(Math.min(60, Number(body.days) || 14));
        ctx.mailInstruction = renderPrompt('system/mail-connector', { days });
      }
    },
    // Only keep job ids that exist: the model may guess.
    async finish(r, scope) {
      const ids = new Set(await listJobIds(scope.person));
      r.emails.forEach((e) => {
        if (!ids.has(e.jobId)) e.jobId = '';
      });
      return r;
    },
  },
  company: {
    async extend(ctx, body, scope) {
      const companySlug = String(body.company ?? '');
      const company = await readCompany(scope.person, companySlug).catch(() => null);
      if (!company) throw new UserError('errors.companyNotFound');
      const { seen: _, ...record } = company;
      const jobs = [];
      for (const id of await listJobIds(scope.person)) {
        const meta = await readJobMeta(scope.person, id);
        if (meta && slug(meta.company) === companySlug) {
          jobs.push({ title: meta.title, text: (await readText(jobPath(scope.person, id, 'job.md'))) ?? '' });
        }
      }
      ctx.company = { record, jobs: jobs.slice(0, 5) };
    },
  },
  job: {
    async finish(r, scope) {
      const job = scope.job!;
      r.requirements.forEach((x, i) => {
        x.id = `r${i + 1}`;
      });
      await writeData(path.join(job.base, 'analysis.json'), r);
      if (!job.meta.title || !job.meta.company) {
        await writeData(path.join(job.base, 'job.yml'), {
          ...job.meta,
          title: job.meta.title || r.title,
          company: job.meta.company || r.company,
        });
      }
      const ev = evidenceOf(scope);
      return { analysis: r, issues: jobIssues(r, ev) };
    },
  },
  messages: {
    check: (_, scope) => requireJobAnalysis(scope),
    async finish(r, scope) {
      await writeData(path.join(scope.job!.base, 'messages.json'), r);
      return r;
    },
  },
  email: { check: (body) => requireText(body.email, 20, 'errors.pasteFullEmail') },
  draft: {},
  interview: {
    async extend(ctx, _, scope) {
      ctx.stories = (await readList(scope.person, 'stories')).map((s) => ({
        title: s.title,
        situation: s.situation,
        action: s.action,
        result: s.result,
      }));
    },
    async finish(r, scope) {
      const ev = evidenceOf(scope);
      r.questions.forEach((q, i) => {
        q.id = `q${i + 1}`;
        q.evidence = q.evidence.filter((e) => ev.has(e));
      });
      const warnings = r.questions
        .filter((q) => q.story)
        .flatMap((q) => {
          const extra = unsupportedNumbers(q.story, q.evidence, ev);
          return extra.length
            ? [message('warnings.storyNumbers', { question: q.question, numbers: extra.join(', ') })]
            : [];
        });
      return { ...r, warnings };
    },
  },
  answer: {
    check: (body) => requireText(body.answer, 20, 'errors.writeAnswerFirst'),
  },
  process: {
    check: (body) => requireText(body.told, 10, 'errors.writeProcess'),
  },
  debrief: {
    check: (body) => requireText(body.transcript, 200, 'errors.pasteTranscript'),
    async extend(ctx, _, scope) {
      await writeData(path.join(scope.base, 'transcripts', `${timestamp()}.txt`), ctx.input.transcript);
    },
  },
  mock: {
    check: (body) => {
      const items = Array.isArray(body.items) ? (body.items as { answer?: unknown }[]) : [];
      if (!items.some((x) => String(x.answer ?? '').trim().length > 10)) {
        throw new UserError('errors.answerOne');
      }
    },
  },
};

/** Requirements the AI marks as met without valid evidence. */
export function jobIssues(analysis: TaskResult<'job'>, ev: Map<string, string>) {
  return analysis.requirements
    .filter(
      (r) =>
        (r.status === 'meets' || r.status === 'partial') &&
        (!r.evidence.length || r.evidence.some((e) => !ev.has(e))),
    )
    .map((r): Issue => ({
      level: 'warn',
      ...message('issues.requirementWithoutEvidence', { requirement: r.text }),
    }));
}

/** Request fields as task input, as strings with sensible limits. */
function readInput(body: Body): TaskInput {
  const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  return {
    ...emptyInput(),
    extra: str(body.extra, 20_000),
    questions: str(body.questions, 20_000),
    email: str(body.email, 60_000),
    purpose: str(body.purpose, 50),
    notes: str(body.notes, 20_000),
    stage: str(body.stage, 200),
    context: str(body.context, 20_000),
    question: str(body.question, 2_000),
    answer: str(body.answer, 20_000),
    told: str(body.told, 20_000),
    transcript: str(body.transcript, 120_000),
    mails: str(body.mails, 60_000),
    mock: items.slice(0, 30).map((x) => ({
      question: str(x.question, 500),
      answer: str(x.answer, 6000),
      seconds: Number(x.seconds) || 0,
    })),
  };
}

/** Sources (CV and LinkedIn texts) the task reads. LinkedIn only reads the one the person picked. */
async function readSources(task: Task, body: Body, scope: TaskScope) {
  if (task !== 'import' && task !== 'linkedin') return [];
  const all = await listFiles(personPath(scope.person, 'sources'));
  const picked = String(body.source ?? '');
  const names = task === 'linkedin' ? (SAFE_FILE.test(picked) && all.includes(picked) ? [picked] : []) : all;
  if (task === 'import' && !names.length) throw new UserError('errors.addSourceFirst');
  return Promise.all(
    names.map(async (name) => ({
      name,
      text: (await readText(personPath(scope.person, 'sources', name))) ?? '',
    })),
  );
}

async function buildContext(task: Task, body: Body, scope: TaskScope): Promise<TaskContext> {
  const job = scope.job;
  const ctx: TaskContext = {
    config: scope.data.config,
    markets: marketNamesForPrompt(scope.data.config.markets),
    profile: scope.data.profile,
    goals: scope.data.goals,
    cv: scope.cv,
    sources: await readSources(task, body, scope),
    job: job
      ? { meta: job.meta, text: job.text, analysis: job.analysis, application: job.application }
      : undefined,
    input: readInput(body),
  };
  await TASK_HANDLERS[task].extend?.(ctx as never, body, scope);
  const feedback = (Array.isArray(body.feedback) ? body.feedback : [])
    .map((x: unknown) => String(x).trim().slice(0, 2000))
    .filter(Boolean)
    .slice(-10);
  if (feedback.length) {
    ctx.refine = { feedback, previous: (await readText(resultFile(scope, task))) ?? '' };
  }
  return ctx;
}

const resultFile = (scope: TaskScope, task: Task) => path.join(scope.base, 'results', `${task}.json`);
const taskFile = (scope: TaskScope, task: Task) => path.join(scope.base, 'tasks', `${task}.md`);

/** Prepares the prompt and saves it where an agent working in the data folder will look for it. */
export async function prepareTask(task: Task, body: Body, scope: TaskScope) {
  TASK_HANDLERS[task].check?.(body, scope);
  const prompt = buildTaskPrompt(task, await buildContext(task, body, scope));
  await removeFile(resultFile(scope, task));
  await writeData(taskFile(scope, task), prompt);
  const relative = path
    .relative(path.dirname(path.dirname(personPath(scope.person))), scope.base)
    .split(path.sep)
    .join('/');
  return { prompt, command: `Do the task data/${relative}/tasks/${task}.md` };
}

/** Prepares the prompt and runs it with an installed AI program. */
export async function runTask(task: Task, body: Body, scope: TaskScope, signal?: AbortSignal) {
  const { prompt } = await prepareTask(task, body, scope);
  const schema = taskJsonSchema(task);
  const options = { model: String(body.model ?? ''), signal };
  const { raw, used, skipped } =
    task === 'mail' && body.connector
      ? { raw: await runMailSearch(prompt, schema, options), used: 'claude', skipped: [] }
      : await runAiRoute(routeFromBody(body), prompt, schema, options);
  await writeData(resultFile(scope, task), raw);
  return { result: await finishTask(task, raw, scope), used, skipped };
}

/** Uses an answer pasted by the person, or the one an agent saved. */
export async function loadTaskResult(task: Task, body: Body, scope: TaskScope) {
  const pasted = typeof body.text === 'string' && body.text.trim() ? body.text : '';
  if (pasted) await writeData(resultFile(scope, task), pasted);
  const raw = pasted || (await readText(resultFile(scope, task)));
  if (!raw) throw new UserError('errors.resultNotSaved');
  return finishTask(task, raw, scope);
}

async function finishTask<T extends Task>(task: T, raw: string, scope: TaskScope): Promise<unknown> {
  const result = asUserError(() => parseResult(task, raw));
  const handler = TASK_HANDLERS[task] as Handler<T>;
  return handler.finish ? handler.finish(result, scope) : result;
}

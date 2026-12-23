/**
 * Builds the prompt for an AI task: the task's instructions (prompts/tasks/<task>.md) inside the shared
 * frame (prompts/task.md), plus the data the task needs. Each task declares its data in TASK_DATA.
 *
 * Contact details are only sent when importing a profile: no other task needs them.
 */
import { z } from 'zod';
import { TASK_SCHEMAS, type Task } from '../../core/ai-tasks.ts';
import { cvTexts } from '../../core/cv-paths.ts';
import { languageInfo } from '../../core/i18n.ts';
import type {
  Application,
  Config,
  Cv,
  Goals,
  JobMeta,
  JobResult,
  Profile,
  Salary,
} from '../../core/schema.ts';
import { dataBlock, personInstruction, renderPrompt } from './prompts.ts';

/** Request fields a task may use. The route sanitizes and truncates them. */
export type TaskInput = {
  extra: string;
  questions: string;
  email: string;
  purpose: string;
  notes: string;
  stage: string;
  context: string;
  question: string;
  answer: string;
  told: string;
  transcript: string;
  mails: string;
  mock: { question: string; answer: string; seconds: number }[];
};

export type TaskContext = {
  config: Config;
  /** English names of the person's markets. */
  markets: string[];
  profile: Profile;
  goals: Goals;
  /** The CV of the scope the task runs in (general, tailored or library document). */
  cv: Cv | null;
  sources: { name: string; text: string }[];
  job?: { meta: JobMeta; text: string; analysis: JobResult | null; application: Application | null };
  input: TaskInput;
  salary?: Salary;
  stories?: { title: string; situation: string; action: string; result: string }[];
  /** Job summaries for patterns, offers and mail (see core/metrics.ts). */
  summary?: unknown;
  company?: { record: unknown; jobs: { title: string; text: string }[] };
  /** Plain instruction for the mail connector (not data). */
  mailInstruction?: string;
  /** To redo an answer: the previous one and the changes the person asked for. */
  refine?: { previous: string; feedback: string[] };
};

export const emptyInput = (): TaskInput => ({
  extra: '',
  questions: '',
  email: '',
  purpose: '',
  notes: '',
  stage: '',
  context: '',
  question: '',
  answer: '',
  told: '',
  transcript: '',
  mails: '',
  mock: [],
});

/** A data block, a plain line, or nothing. */
type Part = string | null | undefined | false | 0;
const block = (name: string, value: unknown): string => dataBlock(name, value);
const optional = (name: string, value: string) => (value.trim() ? block(name, value) : null);

// --- Reusable parts ---

const posting = (c: TaskContext) =>
  c.job &&
  block('job posting', `${c.job.meta.title} — ${c.job.meta.company}\n${c.job.meta.url}\n\n${c.job.text}`);

const analysis = (c: TaskContext) =>
  c.job?.analysis &&
  block('job analysis', { requirements: c.job.analysis.requirements, keywords: c.job.analysis.keywords });

const application = (c: TaskContext) => {
  const a = c.job?.application;
  return (
    a &&
    block('application', {
      sent: a.appliedAt,
      channel: a.channel,
      steps: a.steps.map((s) => s.name),
      currentStep: a.steps[a.current]?.name ?? '',
      history: a.events.slice(-15).map((e) => `${e.at.slice(0, 10)} ${e.type}: ${e.text}`),
      contacts: a.contacts.map((x) => `${x.name} (${x.role})`),
    })
  );
};

const cvTextsBlock = (c: TaskContext, withTarget: boolean) =>
  c.cv &&
  block('CV texts', {
    language: c.cv.language,
    ...(withTarget ? { targetLanguage: c.job?.analysis?.language ?? c.cv.language } : {}),
    texts: cvTexts(c.cv),
  });

const sources = (c: TaskContext) => c.sources.map((s) => block(s.name, s.text));
const jobBasics = (c: TaskContext) => [posting(c), analysis(c)];

/** The data each task needs, besides the profile and goals. */
const TASK_DATA: Record<Task, (c: TaskContext) => Part[]> = {
  import: (c) => sources(c),
  career: () => [],
  cv: (c) => [cvTextsBlock(c, false)],
  linkedin: (c) => sources(c),
  explore: (c) => [optional('request', c.input.extra)],
  salary: (c) => [block('salary', c.salary ?? {}), block('request', c.input.extra)],
  patterns: (c) => [block('applications', c.summary ?? [])],
  offers: (c) => [block('offers', c.summary ?? []), block('salary', c.salary ?? {})],
  mail: (c) => [
    block('open applications', c.summary ?? []),
    optional('pasted emails', c.input.mails),
    c.mailInstruction && `Instruction from the person: ${c.mailInstruction}`,
  ],
  company: (c) =>
    c.company
      ? [
          block('company', c.company.record),
          ...c.company.jobs.map((j, i) => block(`job ${i + 1}`, `${j.title}\n${j.text.slice(0, 6000)}`)),
        ]
      : [],
  job: (c) => [posting(c)],
  tailor: (c) => [cvTextsBlock(c, true), ...jobBasics(c)],
  messages: (c) => [...jobBasics(c), optional('application form questions', c.input.questions)],
  email: (c) => [...jobBasics(c), application(c), block('received email', c.input.email)],
  draft: (c) => [
    ...jobBasics(c),
    application(c),
    block('purpose', `${c.input.purpose || 'other'}\n${c.input.notes}`),
  ],
  interview: (c) => [
    ...jobBasics(c),
    c.stories?.length && block("the person's story bank (use them if they help)", c.stories),
    block('interview', {
      stage: c.input.stage || 'not given',
      context: c.input.context,
      currentStep: c.job?.application?.steps[c.job.application.current]?.name ?? '',
    }),
  ],
  answer: (c) => [
    ...jobBasics(c),
    block('question', c.input.question),
    block("the person's answer", c.input.answer),
  ],
  process: (c) => [
    ...jobBasics(c),
    application(c),
    block('what they were told about the process', c.input.told),
  ],
  debrief: (c) => [
    ...jobBasics(c),
    application(c),
    block('interview', { type: c.input.stage }),
    block('transcript', c.input.transcript),
  ],
  mock: (c) => [...jobBasics(c), block('mock interview', c.input.mock)],
};

/** The JSON schema the answer must follow, as sent to the model and to CLIs that support structured output. */
export const taskJsonSchema = (task: Task) =>
  z.toJSONSchema(TASK_SCHEMAS[task], { io: 'input' }) as Record<string, unknown>;

export function buildTaskPrompt(task: Task, c: TaskContext): string {
  const { contact, ...withoutContact } = c.profile;
  const parts: Part[] = [
    block('profile', task === 'import' ? { contact, ...withoutContact } : withoutContact),
    task !== 'import' && block('goals', c.goals),
    ...TASK_DATA[task](c),
  ];

  let revision = '';
  if (c.refine?.feedback.length) {
    const feedback = c.refine.feedback.map((f, i) => `${i + 1}. ${personInstruction(f)}`).join('\n');
    revision = renderPrompt('shared/revision', { feedback });
    parts.push(block('previous answer', c.refine.previous.slice(0, 60000)));
  }

  return (
    renderPrompt('task', {
      instructions: renderPrompt(`tasks/${task}`, {}),
      revision,
      language: languageInfo(c.config.uiLanguage).englishName,
      markets: c.markets.join(', ') || 'not specified',
      date: new Date().toISOString().slice(0, 10),
      schema: JSON.stringify(taskJsonSchema(task)),
      data: parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join('\n\n'),
    }) + '\n'
  );
}

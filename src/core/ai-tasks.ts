/**
 * Catalog of AI tasks and the schema each answer must match.
 * Whatever runs the task (an installed CLI, an agent in the folder, or a chat the person copies into),
 * the answer goes through `parseResult` and is validated here.
 */
import type { z } from 'zod';
import { LocalizedError } from './i18n.ts';
import {
  AnswerResult,
  CareerResult,
  CompanyResult,
  CvReviewResult,
  DebriefResult,
  Draft,
  EmailRead,
  ExploreResult,
  ImportResult,
  InterviewResult,
  JobResult,
  LinkedinResult,
  MailResult,
  MessagesResult,
  MockResult,
  OffersResult,
  PatternsResult,
  ProcessResult,
  SalaryResult,
} from './schema.ts';

export const TASK_SCHEMAS = {
  import: ImportResult,
  career: CareerResult,
  cv: CvReviewResult,
  linkedin: LinkedinResult,
  explore: ExploreResult,
  salary: SalaryResult,
  patterns: PatternsResult,
  mail: MailResult,
  offers: OffersResult,
  company: CompanyResult,
  job: JobResult,
  tailor: CvReviewResult,
  messages: MessagesResult,
  email: EmailRead,
  draft: Draft,
  interview: InterviewResult,
  answer: AnswerResult,
  process: ProcessResult,
  debrief: DebriefResult,
  mock: MockResult,
} as const;

export type Task = keyof typeof TASK_SCHEMAS;
export type TaskResult<T extends Task> = z.infer<(typeof TASK_SCHEMAS)[T]>;

/** Tasks that only make sense inside a job. The rest run on the person. */
export const JOB_TASKS = [
  'job',
  'tailor',
  'messages',
  'email',
  'draft',
  'interview',
  'answer',
  'process',
  'debrief',
  'mock',
] as const satisfies readonly Task[];

/** True if `name` is a task that can run in this scope (inside a job or on the person). */
export const isTask = (name: string, inJob: boolean): name is Task =>
  Object.hasOwn(TASK_SCHEMAS, name) && (JOB_TASKS as readonly string[]).includes(name) === inJob;

/**
 * Extracts the JSON object from a raw answer (it may come wrapped in prose or a ```json block)
 * and validates it. Throws a LocalizedError the person can act on.
 */
export function parseResult<T extends Task>(task: T, raw: string): TaskResult<T> {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) throw new LocalizedError('errors.noJson');
  let json: unknown;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new LocalizedError('errors.brokenJson');
  }
  const result = TASK_SCHEMAS[task].safeParse(json);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new LocalizedError('errors.unexpectedFormat', { details });
  }
  return result.data as TaskResult<T>;
}

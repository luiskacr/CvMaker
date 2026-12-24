/**
 * Tasks for connected chat apps and agents (MCP). When the person uses "With an agent", CvMaker saves the
 * task in a tasks/ folder (src/server/ai/tasks.ts). Apps connected with the person's permission can list the
 * pending tasks, read one and send back its result, which CvMaker validates and then shows in the app for the
 * person to review. Nothing else of the data folder is exposed.
 */
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { isTask, parseResult, type Task } from '../../core/ai-tasks.ts';
import { taskJsonSchema } from '../ai/prompt-builder.ts';
import { asUserError, NotFoundError, UserError } from '../errors.ts';
import { dataDir, readText, SAFE_ID, writeData } from '../storage/store.ts';

/** Where tasks can live: a person, one of their jobs, or one of their documents. */
const TASK_PATH = /^([a-z0-9][a-z0-9-]*)(?:\/(jobs|docs)\/([a-z0-9][a-z0-9-]*))?\/tasks\/([a-z]+)$/;

export type AgentTask = {
  id: string;
  person: string;
  task: Task;
  job?: string;
  doc?: string;
  created: string;
};

const peopleDir = () => path.join(dataDir(), 'people');
const encode = (relative: string) => Buffer.from(relative).toString('base64url');

/** Resolves a task id to its files, rejecting anything outside the allowed places. */
function resolve(id: string) {
  const relative = Buffer.from(String(id), 'base64url').toString('utf8');
  const m = TASK_PATH.exec(relative);
  if (!m || !SAFE_ID.test(m[1]) || !isTask(m[4], m[2] === 'jobs'))
    throw new NotFoundError('errors.taskNotFound');
  const base = path.join(peopleDir(), m[1], ...(m[2] ? [m[2], m[3]] : []));
  return {
    task: m[4] as Task,
    person: m[1],
    job: m[2] === 'jobs' ? m[3] : undefined,
    doc: m[2] === 'docs' ? m[3] : undefined,
    taskFile: path.join(base, 'tasks', `${m[4]}.md`),
    resultFile: path.join(base, 'results', `${m[4]}.json`),
  };
}

const mtime = (file: string) =>
  stat(file).then(
    (s) => s.mtimeMs,
    () => 0,
  );
const dirs = (dir: string) =>
  readdir(dir, { withFileTypes: true }).then(
    (list) => list.filter((d) => d.isDirectory() && SAFE_ID.test(d.name)).map((d) => d.name),
    () => [] as string[],
  );

/** Tasks waiting for a result: no result yet, or one older than the task. Newest first. */
export async function listPendingTasks(): Promise<AgentTask[]> {
  const bases: string[] = [];
  for (const person of await dirs(peopleDir())) {
    bases.push(person);
    for (const kind of ['jobs', 'docs'])
      for (const sub of await dirs(path.join(peopleDir(), person, kind)))
        bases.push(`${person}/${kind}/${sub}`);
  }
  const out: (AgentTask & { at: number })[] = [];
  for (const base of bases) {
    const files = await readdir(path.join(peopleDir(), base, 'tasks')).catch(() => [] as string[]);
    for (const file of files.filter((f) => f.endsWith('.md'))) {
      const relative = `${base}/tasks/${file.slice(0, -3)}`;
      if (!TASK_PATH.test(relative)) continue;
      let r;
      try {
        r = resolve(encode(relative));
      } catch {
        continue;
      }
      const [taskAt, resultAt] = await Promise.all([mtime(r.taskFile), mtime(r.resultFile)]);
      if (!taskAt || resultAt >= taskAt) continue;
      out.push({
        id: encode(relative),
        person: r.person,
        task: r.task,
        ...(r.job ? { job: r.job } : {}),
        ...(r.doc ? { doc: r.doc } : {}),
        created: new Date(taskAt).toISOString(),
        at: taskAt,
      });
    }
  }
  return out.sort((a, b) => b.at - a.at).map(({ at: _, ...task }) => task);
}

/** The instructions of a task and the JSON schema its answer must follow. */
export async function getTask(id: string) {
  const r = resolve(id);
  const prompt = await readText(r.taskFile);
  if (prompt === null) throw new NotFoundError('errors.taskNotFound');
  return { id, task: r.task, person: r.person, prompt, schema: taskJsonSchema(r.task) };
}

/** Saves the answer of a task after checking it has the expected format. The person reviews it in the app. */
export async function submitTaskResult(id: string, text: unknown) {
  const r = resolve(id);
  if ((await readText(r.taskFile)) === null) throw new NotFoundError('errors.taskNotFound');
  const raw = typeof text === 'string' ? text : JSON.stringify(text ?? '');
  if (!raw.trim()) throw new UserError('errors.resultNotSaved');
  asUserError(() => parseResult(r.task, raw)); // A readable error (400) the agent can act on.
  await writeData(r.resultFile, raw);
  return { ok: true };
}

/** Whether a task in a scope has a result newer than the task (the app waits for it). */
export async function taskResultReady(base: string, task: Task): Promise<boolean> {
  const [taskAt, resultAt] = await Promise.all([
    mtime(path.join(base, 'tasks', `${task}.md`)),
    mtime(path.join(base, 'results', `${task}.json`)),
  ]);
  return resultAt > 0 && resultAt >= taskAt;
}

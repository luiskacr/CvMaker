/**
 * Conversations with the AI:
 * - Job assistant: talks about all jobs or one job. It only reads and advises; it never changes data.
 * - Achievement coach: asks about one position to uncover measurable results and proposes CV bullets.
 * Histories are stored in chats/<scope>.json (last 100 messages).
 */
import { findJsonObject } from '../../core/json-answer.ts';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { languageInfo, translator } from '../../core/i18n.ts';
import { marketNamesForPrompt } from '../services/markets.ts';
import { CoachReply, stage } from '../../core/schema.ts';
import { UserError } from '../errors.ts';
import { loadJob, loadJobSummaries, type JobRecord } from '../storage/jobs.ts';
import { personFile, type PersonData } from '../storage/people.ts';
import { personPath, readData, removeFile, writeData } from '../storage/store.ts';
import { dataBlock, personInstruction, renderPrompt } from './prompts.ts';
import type { AiRouteStep } from '../../core/ai-routing.ts';
import { runAiRoute, type RunOptions } from './providers/index.ts';

const Message = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  at: z.string(),
});
export type Message = z.infer<typeof Message>;

const MAX_STORED = 100;
const MAX_QUESTION = 4000;
/** "jobs" (all jobs) or "job-<id>" (one job). */
const ASSISTANT_SCOPE = /^(jobs|job-[a-z0-9][a-z0-9-]{0,60})$/;

const chatFile = (person: string, scope: string) => personPath(person, 'chats', `${scope}.json`);
const assistantFile = (person: string, scope: string) => {
  if (!ASSISTANT_SCOPE.test(scope)) throw new UserError('errors.invalidChat');
  return chatFile(person, scope);
};
const coachFile = (person: string, position: string) =>
  chatFile(person, `coach-${position.replace(/[^a-z0-9-]/g, '-')}`);

const readHistory = async (file: string) =>
  z
    .array(Message)
    .catch([])
    .parse((await readData(file)) ?? []);
const languageName = (p: PersonData) => languageInfo(p.config.uiLanguage).englishName;

/** Parses `{"<key>": ...}` from an answer; falls back to the raw text. */
function parseJsonAnswer(raw: string): Record<string, unknown> | null {
  const found = findJsonObject(raw);
  return found.ok ? found.value : null;
}

async function appendTurn(file: string, history: Message[], question: string, answer: string) {
  const at = new Date().toISOString();
  const next: Message[] = [
    ...history,
    { id: randomUUID().slice(0, 8), role: 'user' as const, text: question, at },
    {
      id: randomUUID().slice(0, 8),
      role: 'assistant' as const,
      text: answer.trim(),
      at: new Date().toISOString(),
    },
  ].slice(-MAX_STORED);
  await writeData(file, next);
  return next;
}

const transcript = (history: Message[], last: number, assistantName: string) =>
  history
    .slice(-last)
    .map((m) => `${m.role === 'user' ? 'PERSON' : assistantName}: ${m.text}`)
    .join('\n\n');

// --- Job assistant ---

export const assistantHistory = (person: string, scope: string) => readHistory(assistantFile(person, scope));
export const clearAssistant = (person: string, scope: string) => removeFile(assistantFile(person, scope));

/** What the assistant needs to know, summarized. Never includes contact details. */
async function assistantData(person: string, p: PersonData, scope: string): Promise<string[]> {
  const profile = {
    headline: p.profile.headline,
    summary: p.profile.summary.slice(0, 1200),
    experience: p.profile.experience.map((x) => ({
      id: x.id,
      title: x.title,
      company: x.company,
      from: x.start,
      to: x.end || 'current',
      achievements: x.bullets.map((b) => b.text).slice(0, 6),
    })),
    skills: p.profile.skills.map((x) => `${x.label}: ${x.text}`),
    languages: p.profile.languages.map((x) => `${x.label} ${x.text}`),
  };
  const career = (await readData(personFile(person, 'career'))) as { current?: unknown } | null;
  const parts = [
    dataBlock('profile', profile),
    dataBlock('goals', { ...p.goals, profileToday: career?.current ?? null }),
  ];

  if (scope === 'jobs') {
    const jobs = await loadJobSummaries(person);
    parts.push(
      dataBlock(
        'jobs and applications',
        jobs.map((j) => {
          const a = j.app;
          const essentials = j.analysis?.requirements.filter((r) => r.kind === 'essential') ?? [];
          return {
            id: j.id,
            title: j.meta.title,
            company: j.meta.company,
            saved: j.meta.created.slice(0, 10),
            stage: stage(a),
            step: a?.steps[a.current]?.name ?? '',
            applied: a?.appliedAt ?? '',
            next: a?.next ?? null,
            lastChange: a?.events.at(-1)?.at?.slice(0, 10) ?? '',
            closed: a?.closed ?? null,
            recommendation: j.analysis?.decision ?? null,
            essentials: {
              withEvidence: essentials.filter((r) => r.status === 'meets').length,
              partial: essentials.filter((r) => r.status === 'partial').length,
              notInProfile: essentials.filter((r) => r.status === 'missing').map((r) => r.text),
            },
            workMode: j.analysis?.remote ?? null,
            salary: j.analysis?.salary || j.interview?.salaryStated || '',
          };
        }),
      ),
    );
    return parts;
  }

  let job: JobRecord;
  try {
    job = await loadJob(person, scope.slice(4));
  } catch {
    throw new UserError('errors.jobNotFound');
  }
  parts.push(
    dataBlock('job posting', `${job.meta.title} — ${job.meta.company}\n${job.text.slice(0, 15000)}`),
  );
  if (job.analysis) {
    const { requirements, decision, remote, keywords } = job.analysis;
    parts.push(dataBlock('analysis', { requirements, decision, workMode: remote, keywords }));
  }
  const a = job.application;
  if (a) {
    parts.push(
      dataBlock('application', {
        sent: a.appliedAt,
        channel: a.channel,
        steps: a.steps.map((s) => s.name),
        currentStep: a.steps[a.current]?.name,
        next: a.next,
        closed: a.closed,
        history: a.events.slice(-30).map((e) => `${e.at.slice(0, 16)} ${e.type}: ${e.text}`),
        contacts: a.contacts.map((c) => `${c.name} (${c.role})`),
      }),
    );
  }
  if (job.interview) {
    const i = job.interview;
    parts.push(
      dataBlock('interview', {
        type: i.stage,
        notes: i.notes,
        focus: i.prep?.focus ?? [],
        salaryStated: i.salaryStated,
        offer: i.offer,
      }),
    );
  }
  return parts;
}

export async function askAssistant(
  person: string,
  p: PersonData,
  scope: string,
  message: string,
  options: RunOptions & { route: AiRouteStep[] },
) {
  const question = message.trim();
  if (!question) throw new UserError('errors.writeQuestion');
  if (question.length > MAX_QUESTION) throw new UserError('errors.questionTooLong');
  const file = assistantFile(person, scope);
  const history = await readHistory(file);
  const turns = transcript(history, 20, 'ASSISTANT');
  const prompt = renderPrompt('chat/job-assistant', {
    scope: scope === 'jobs' ? 'all their jobs and applications' : 'this job and its application',
    language: languageName(p),
    date: new Date().toISOString().slice(0, 10),
    markets: marketNamesForPrompt(p.config.markets).join(', '),
    data: (await assistantData(person, p, scope)).join('\n\n'),
    conversation: turns ? `Conversation so far:\n${dataBlock('conversation', turns)}\n\n` : '',
    message: personInstruction(question),
  });
  const schema = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] };
  const { raw } = await runAiRoute(options.route, prompt, schema, options);
  const json = parseJsonAnswer(raw);
  return appendTurn(file, history, question, typeof json?.answer === 'string' ? json.answer : raw);
}

// --- Achievement coach ---

export const coachHistory = (person: string, position: string) => readHistory(coachFile(person, position));
export const clearCoach = (person: string, position: string) => removeFile(coachFile(person, position));

export async function askCoach(
  person: string,
  p: PersonData,
  position: string,
  message: string,
  options: RunOptions & { route: AiRouteStep[] },
) {
  const job = p.profile.experience.find((x) => x.id === position);
  if (!job) throw new UserError('errors.positionNotFound');
  const file = coachFile(person, position);
  const history = await readHistory(file);
  const text = message.trim() || translator(p.config.uiLanguage)('server.letsStart');
  const turns = transcript(history, 30, 'COACH');
  const data = [
    dataBlock('position', {
      title: job.title,
      company: job.company,
      from: job.start,
      to: job.end || 'current',
      currentBullets: job.bullets.map((b) => b.text),
    }),
    dataBlock('goals', p.goals),
    turns && dataBlock('conversation', turns),
  ].filter(Boolean);
  const prompt = renderPrompt('chat/achievement-coach', {
    language: languageName(p),
    data: data.join('\n'),
    message: personInstruction(text),
  });
  const schema = {
    type: 'object',
    properties: {
      reply: { type: 'string' },
      proposals: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            basis: { type: 'string' },
            estimated: { type: 'boolean' },
            measure: { type: 'string' },
          },
          required: ['text'],
        },
      },
    },
    required: ['reply'],
  };
  const { raw } = await runAiRoute(options.route, prompt, schema, options);
  const parsed = CoachReply.safeParse(parseJsonAnswer(raw));
  const reply = parsed.success ? parsed.data : { reply: raw, proposals: [] };
  return { history: await appendTurn(file, history, text, reply.reply), proposals: reply.proposals };
}

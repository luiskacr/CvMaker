/**
 * Data model. Every file stored under data/people/<person>/ is validated with one of these Zod schemas,
 * and every AI answer is validated with one of the *Result schemas before it is used.
 *
 * Field names are part of the on-disk format: renaming one breaks existing data.
 */
import { z } from 'zod';
import { DEFAULT_LANG, isLanguage, type Message } from './i18n.ts';

const text = z.string().default('');
const id = z.string().default('');
const ids = z.array(z.string()).default([]);
const strings = z.array(z.string()).default([]);
/** A language with a locale file in src/locales. */
const language = z.string().refine(isLanguage, 'unknown language');
/** Market ids: bundled in /markets or added by the person. */
export const MARKET_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const confidence = z.enum(['low', 'medium', 'high']);

// ---------------------------------------------------------------------------
// Profile: the master record of facts. Every item has an ID that CVs cite as evidence.
// ---------------------------------------------------------------------------

export const Bullet = z.object({ id, text: z.string() });
const bullets = z.array(Bullet).default([]);
export const Job = z.object({
  id,
  company: text,
  title: text,
  location: text,
  start: text,
  end: text,
  bullets,
});
export const Study = z.object({
  id,
  school: text,
  degree: text,
  location: text,
  start: text,
  end: text,
  bullets,
});
export const Project = z.object({ id, name: text, role: text, start: text, end: text, bullets });
export const Line = z.object({ id, label: text, text });
export const Profile = z.object({
  contact: z
    .object({ name: text, email: text, phone: text, location: text, links: strings })
    .default({ name: '', email: '', phone: '', location: '', links: [] }),
  headline: text,
  summary: text,
  experience: z.array(Job).default([]),
  education: z.array(Study).default([]),
  projects: z.array(Project).default([]),
  skills: z.array(Line).default([]),
  certifications: z.array(Line).default([]),
  languages: z.array(Line).default([]),
});
export type Profile = z.infer<typeof Profile>;

export const Config = z
  .object({
    name: z.string().min(1).max(100),
    uiLanguage: language.default(DEFAULT_LANG),
    cvLanguage: language.default(DEFAULT_LANG),
    /** Legacy single market; kept so that old profiles still load. */
    market: z.string().optional(),
    /** Countries or regions where the person is looking for work (ids from the market catalog). */
    markets: z.array(z.string().regex(MARKET_ID)).default([]),
    /** Days without news before suggesting a follow-up. 0 disables the suggestion. */
    followUpDays: z.number().int().min(0).max(60).default(7),
  })
  .transform((c) => {
    const markets = c.markets.length ? c.markets : c.market ? [c.market] : ['remote'];
    return { ...c, markets, market: markets[0] };
  });
export type Config = z.infer<typeof Config>;

export const Goals = z.object({ targets: strings, notes: text });
export type Goals = z.infer<typeof Goals>;

// ---------------------------------------------------------------------------
// CV documents. Each bullet keeps the profile IDs that back it up.
// ---------------------------------------------------------------------------

const CvBullet = z.object({ id: z.string(), text: z.string(), evidence: ids });
export const CvEntry = z.object({
  id: z.string(),
  org: text,
  role: text,
  location: text,
  dates: text,
  bullets: z.array(CvBullet).default([]),
});
export const CvSection = z.object({
  id: z.string(),
  key: z.string(),
  kind: z.enum(['text', 'entries', 'lines']),
  title: text,
  text,
  entries: z.array(CvEntry).default([]),
  lines: z.array(Line).default([]),
});
export type CvSection = z.infer<typeof CvSection>;
export const Cv = z.object({
  language,
  template: z.string(),
  paper: z.enum(['Letter', 'A4']),
  scale: z.number().min(0.8).max(1.2).default(1),
  header: z.object({ name: text, headline: text, contact: text }),
  sections: z.array(CvSection),
  changes: z
    .array(
      z.object({ path: z.string(), before: z.string(), after: z.string(), reason: text, at: z.string() }),
    )
    .default([]),
});
export type Cv = z.infer<typeof Cv>;

/** Cover letter: same header and typography as the CV, free text body. */
export const Letter = z.object({
  kind: z.literal('letter'),
  language: language.default('es'),
  template: z.string().default('classic'),
  paper: z.enum(['Letter', 'A4']).default('Letter'),
  header: z.object({ name: text, contact: text }),
  date: text,
  recipient: text,
  subject: text,
  body: text,
  closing: text,
  signature: text,
});
export type Letter = z.infer<typeof Letter>;

/** Document library: every CV or letter has a current version, saved versions and an optional parent. */
export const DocMeta = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(['cv', 'letter']),
  parent: text,
  job: text,
  created: z.string(),
  updated: text,
});
export type DocMeta = z.infer<typeof DocMeta>;
export type DocEntry = DocMeta & { id: string; versions: number; language: string };
export type DocVersion = { id: string; at: string; message: string };

// ---------------------------------------------------------------------------
// Jobs and applications (the CRM).
// ---------------------------------------------------------------------------

export const JobMeta = z.object({ title: text, company: text, url: text, created: text });
export type JobMeta = z.infer<typeof JobMeta>;

export const STEP_CATEGORIES = ['applied', 'in_process', 'offer'] as const;
export const CLOSE_REASONS = [
  'rejected',
  'no_response',
  'withdrawn',
  'closed',
  'accepted',
  'declined',
  'cancelled',
] as const;
export const EVENT_TYPES = [
  'saved',
  'applied',
  'step',
  'note',
  'email_in',
  'email_out',
  'interview',
  'closed',
  'reopened',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export type CloseReason = (typeof CLOSE_REASONS)[number];

export const Step = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(STEP_CATEGORIES),
  doneAt: text,
});
export type Step = z.infer<typeof Step>;
export const Application = z.object({
  appliedAt: text,
  channel: text,
  cvFile: text,
  steps: z.array(Step).default([]),
  current: z.number().int().min(0).default(0),
  next: z.object({ text, date: text }).default({ text: '', date: '' }),
  closed: z
    .object({ reason: z.enum(CLOSE_REASONS), at: z.string(), note: text })
    .nullable()
    .default(null),
  contacts: z
    .array(z.object({ id: z.string(), name: text, role: text, email: text, link: text }))
    .default([]),
  events: z.array(z.object({ id: z.string(), at: z.string(), type: z.enum(EVENT_TYPES), text })).default([]),
});
export type Application = z.infer<typeof Application>;

export type Stage = 'saved' | 'applied' | 'in_process' | 'offer' | 'closed';
/** Where an application stands. Saving a job is not applying: without a send date it stays "saved". */
export function stage(a: Application | null): Stage {
  if (!a) return 'saved';
  if (a.closed) return 'closed';
  if (!a.appliedAt) return 'saved';
  return a.steps[a.current]?.category ?? 'applied';
}

/** Scam or misleading-offer signals the person can mark on a company. */
export const SIGNALS = [
  'payment',
  'freemail',
  'noInterview',
  'unrealPay',
  'urgency',
  'earlyData',
  'noWebsite',
  'vague',
] as const;
export const Company = z.object({
  name: z.string(),
  /** Wait before applying again: only if the company said so or the person decided it. */
  waitUntil: text,
  source: z.enum(['company', 'self', '']).default(''),
  note: text,
  website: text,
  careersUrl: text,
  watch: z.boolean().default(false),
  keywords: text,
  /** Personal rating from 0 (not rated) to 5. */
  rating: z.number().int().min(0).max(5).default(0),
  notes: text,
  signals: z.array(z.enum(SIGNALS)).default([]),
  // Managed by the company monitor, never by the form.
  lastChecked: text,
  lastCount: z.number().int().default(0),
  lastError: text,
  seen: strings,
});
export type Company = z.infer<typeof Company>;

export const SavedSearch = z.object({
  id: z.string(),
  name: z.string(),
  keywords: z.string(),
  markets: strings,
  remote: z.boolean().default(false),
  notes: text,
});
export type SavedSearch = z.infer<typeof SavedSearch>;

/** Reusable interview stories (situation, task, action, result). */
export const Story = z.object({
  id: z.string(),
  title: z.string(),
  situation: text,
  task: text,
  action: text,
  result: text,
  tags: text,
  evidence: ids,
  source: text,
});
export type Story = z.infer<typeof Story>;

/** Improvement topics, wherever they come from (interviews, analysis, coach). */
export const Growth = z.object({
  id: z.string(),
  topic: z.string(),
  detail: text,
  source: z.enum(['debrief', 'interview', 'career', 'coach', 'manual']).default('manual'),
  status: z.enum(['open', 'working', 'done']).default('open'),
  created: text,
});
export type Growth = z.infer<typeof Growth>;

/** ISO 4217 currency code (USD, EUR, MXN, CRC...). New records take the market's currency. */
const currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .default('USD');
const period = z.enum(['month', 'year']).default('month');
const amount = z.number().nonnegative().nullable().default(null);

export const OfferDetails = z.object({
  salary: amount,
  currency,
  period,
  bonus: text,
  benefits: text,
  mode: z.enum(['remote', 'hybrid', 'onsite', '']).default(''),
  start: text,
  deadline: text,
  notes: text,
  /** Personal rating from 0 to 5 for each criterion. */
  ratings: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
});
export type OfferDetails = z.infer<typeof OfferDetails>;

const money = { currency, period, basis: z.enum(['gross', 'net']).default('gross') };
export const Salary = z.object({
  ...money,
  minimum: amount,
  target: amount,
  opening: amount,
  notes: text,
  references: z
    .array(
      z.object({
        id: z.string(),
        source: text,
        url: text,
        date: text,
        role: text,
        place: text,
        kind: z.enum(['base', 'total']).default('base'),
        low: amount,
        high: amount,
        ...money,
        note: text,
      }),
    )
    .default([]),
});
export type Salary = z.infer<typeof Salary>;

// ---------------------------------------------------------------------------
// Agent inbox: job proposals from external agents. Untrusted content: stored as text, the person decides.
// ---------------------------------------------------------------------------

export const PERSON_ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
export const Proposal = z.object({
  person: z.string().regex(PERSON_ID).optional(),
  title: z.string().trim().min(2).max(200),
  company: z.string().trim().max(200).default(''),
  location: z.string().trim().max(200).default(''),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((u) => !u || /^https?:\/\//.test(u), 'url must start with http(s)://')
    .default(''),
  text: z.string().trim().min(80).max(50000),
  note: z.string().trim().max(2000).default(''),
  agent: z.string().trim().max(80).default('agent'),
});
export const InboxItem = Proposal.omit({ person: true }).extend({
  id: z.string(),
  receivedAt: z.string(),
  status: z.enum(['new', 'later', 'accepted', 'dismissed']).default('new'),
  jobId: text,
  duplicateOf: text,
});
export type InboxItem = z.infer<typeof InboxItem>;

/** Anything with a date in the search: interviews, next steps, suggested follow-ups and waits. */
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

// ---------------------------------------------------------------------------
// AI results. Prompts live in /prompts; these schemas define the JSON each task must return.
// ---------------------------------------------------------------------------

export const ImportResult = z.object({ profile: Profile, conflicts: strings, questions: strings });

export const CareerResult = z.object({
  current: z.object({ title: z.string(), level: z.string(), summary: z.string(), evidence: ids }),
  fits: z.array(
    z.object({
      role: z.string(),
      group: z.enum(['ready', 'reachable', 'bridge', 'future']),
      why: z.string(),
      evidence: ids,
      missing: strings,
    }),
  ),
  gaps: z.array(
    z.object({
      target: z.string(),
      gap: z.string(),
      type: z.enum(['experience', 'education', 'certification', 'language', 'unwritten']),
      why: z.string(),
      action: z.string(),
      proof: z.string(),
    }),
  ),
  questions: strings,
});
export type CareerResult = z.infer<typeof CareerResult>;

export const CvReviewResult = z.object({
  suggestions: z.array(
    z.object({
      path: z.string(),
      original: z.string(),
      proposed: z.string(),
      reason: z.string(),
      evidence: ids,
      requirements: strings,
    }),
  ),
  notes: strings,
});
export type Suggestion = z.infer<typeof CvReviewResult>['suggestions'][number] & { warnings: Message[] };

export const JobResult = z.object({
  title: z.string(),
  company: z.string(),
  location: text,
  language,
  seniority: text,
  summary: text,
  remote: z.object({
    mode: z.enum(['onsite', 'hybrid', 'remote', 'unknown']),
    regions: text,
    fitsMarket: z.enum(['yes', 'no', 'unknown']),
  }),
  salary: text,
  requirements: z.array(
    z.object({
      id: text,
      text: z.string(),
      kind: z.enum(['essential', 'nice']),
      status: z.enum(['meets', 'partial', 'missing', 'unknown']),
      evidence: ids,
      note: text,
    }),
  ),
  keywords: z.array(z.object({ term: z.string(), found: z.boolean() })).default([]),
  knockouts: strings,
  decision: z.object({ value: z.enum(['apply', 'referral', 'skip']), why: z.string() }),
});
export type JobResult = z.infer<typeof JobResult>;

export const MessagesResult = z.object({
  recruiter: z.string(),
  connection: text,
  coverLetter: z.string(),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
});
export type MessagesResult = z.infer<typeof MessagesResult>;

export const EMAIL_KINDS = [
  'rejection',
  'interview',
  'assessment',
  'request',
  'offer',
  'acknowledgement',
  'other',
] as const;
const closeReasonOrEmpty = z.enum([...CLOSE_REASONS, '']).default('');
const emailAction = z.enum(['advance', 'close', 'none']);

export const EmailRead = z.object({
  kind: z.enum(EMAIL_KINDS),
  says: z.string(),
  mayMean: z.array(z.object({ text: z.string(), confidence })).default([]),
  cannotKnow: strings,
  suggestion: z.object({ action: emailAction, reason: closeReasonOrEmpty, note: text }),
  waitMentioned: text,
  reply: z.object({ subject: text, body: text }),
});
export type EmailRead = z.infer<typeof EmailRead>;

export const Draft = z.object({ subject: z.string(), body: z.string() });
export type Draft = z.infer<typeof Draft>;

export const QUESTION_KINDS = [
  'behavioral',
  'technical',
  'role',
  'motivation',
  'logistics',
  'salary',
] as const;
export const InterviewResult = z.object({
  focus: strings,
  questions: z.array(
    z.object({
      id: text,
      question: z.string(),
      kind: z.enum(QUESTION_KINDS),
      level: z.enum(['basic', 'intermediate', 'advanced']).default('intermediate'),
      why: text,
      tips: text,
      evidence: ids,
      story: text,
    }),
  ),
  askThem: z.array(z.object({ question: z.string(), why: text })).default([]),
  prepare: z.array(z.object({ topic: z.string(), why: text, how: text })).default([]),
});
export type InterviewResult = z.infer<typeof InterviewResult>;

export const AnswerResult = z.object({
  strengths: strings,
  improve: strings,
  better: text,
  followUps: strings,
});
export type AnswerResult = z.infer<typeof AnswerResult>;

export const ProcessResult = z.object({
  steps: z.array(z.object({ name: z.string(), category: z.enum(STEP_CATEGORIES) })),
  note: text,
});
export type ProcessResult = z.infer<typeof ProcessResult>;

export const DebriefResult = z.object({
  summary: z.string(),
  asked: z
    .array(
      z.object({
        question: z.string(),
        how: z.enum(['good', 'ok', 'weak', 'unknown']).default('unknown'),
        note: text,
      }),
    )
    .default([]),
  wentWell: strings,
  improve: z.array(z.object({ point: z.string(), better: text })).default([]),
  nextSteps: strings,
  learned: strings,
  salary: text,
  followUp: z.object({ subject: text, body: text }).default({ subject: '', body: '' }),
});
export type DebriefResult = z.infer<typeof DebriefResult>;

export const MockResult = z.object({
  overall: z.string(),
  perQuestion: z
    .array(z.object({ question: z.string(), good: text, improve: text, better: text }))
    .default([]),
  focus: strings,
});
export type MockResult = z.infer<typeof MockResult>;

export const CompanyResult = z.object({
  summary: z.string(),
  signals: z.array(z.object({ text: z.string(), level: confidence })).default([]),
  verify: strings,
  questions: strings,
});
export type CompanyResult = z.infer<typeof CompanyResult>;

export const PatternsResult = z.object({
  patterns: z.array(z.object({ finding: z.string(), jobs: strings, confidence })).default([]),
  suggestions: z.array(z.object({ action: z.string(), why: text })).default([]),
  cannotConclude: strings,
});
export type PatternsResult = z.infer<typeof PatternsResult>;

export const MailResult = z.object({
  emails: z
    .array(
      z.object({
        jobId: text,
        company: text,
        subject: text,
        kind: z.enum(EMAIL_KINDS),
        summary: z.string(),
        action: emailAction.default('none'),
        reason: closeReasonOrEmpty,
        date: text,
      }),
    )
    .default([]),
  note: text,
});
export type MailResult = z.infer<typeof MailResult>;

export const OffersResult = z.object({
  summary: z.string(),
  offers: z.array(z.object({ jobId: z.string(), pros: strings, cons: strings })).default([]),
  questions: strings,
});
export type OffersResult = z.infer<typeof OffersResult>;

export const SalaryResult = z.object({
  summary: z.string(),
  position: text,
  profileFit: text,
  toReach: z.array(z.object({ gap: z.string(), action: z.string() })).default([]),
  selling: z.array(z.object({ point: z.string(), evidence: ids })).default([]),
  script: z
    .array(z.object({ moment: z.enum(['early', 'number', 'offer', 'counter']), say: z.string() }))
    .default([]),
  compare: strings,
  missing: strings,
  cautions: strings,
});
export type SalaryResult = z.infer<typeof SalaryResult>;

export const LinkedinResult = z.object({
  differences: z
    .array(z.object({ field: z.string(), linkedin: z.string(), profile: z.string(), advice: z.string() }))
    .default([]),
  suggestions: z.array(
    z.object({
      section: z.string(),
      original: text,
      proposed: z.string(),
      reason: z.string(),
      evidence: ids,
    }),
  ),
  checklist: strings,
});
export type LinkedinResult = z.infer<typeof LinkedinResult>;

export const ExploreResult = z.object({
  note: text,
  roles: z.array(
    z.object({
      title: z.string(),
      aka: strings,
      trend: z.enum(['established', 'growing', 'emerging']),
      fit: z.enum(['strong', 'partial', 'stretch']),
      why: z.string(),
      evidence: ids,
      gaps: strings,
      keywords: strings,
      industries: strings,
      pitch: text,
    }),
  ),
});
export type ExploreResult = z.infer<typeof ExploreResult>;

export const CoachReply = z.object({
  reply: z.string(),
  proposals: z
    .array(z.object({ text: z.string(), basis: text, estimated: z.boolean().default(false), measure: text }))
    .default([]),
});
export type CoachReply = z.infer<typeof CoachReply>;

/** What is stored per job about interviews: preparation, practice, notes, debriefs and offer. */
export const Interview = z.object({
  stage: text,
  context: text,
  prep: InterviewResult.nullable().default(null),
  answers: z
    .record(
      z.string(),
      z.object({ answer: z.string(), feedback: AnswerResult.nullable().default(null), at: text }),
    )
    .default({}),
  notes: text,
  salaryStated: text,
  offer: text,
  debriefs: z.array(z.object({ at: z.string(), stage: text, result: DebriefResult })).default([]),
  offerDetails: OfferDetails.nullable().default(null),
  mocks: z
    .array(
      z.object({
        at: z.string(),
        mode: text,
        items: z.array(z.object({ question: z.string(), answer: text, seconds: z.number().default(0) })),
        result: MockResult.nullable().default(null),
      }),
    )
    .default([]),
});
export type Interview = z.infer<typeof Interview>;

/** A data-quality notice shown in the UI. */
export type Issue = Message & { level: 'error' | 'warn' | 'info' };

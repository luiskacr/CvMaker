import { z } from 'zod';
import { legacyMarket, MARKET_IDS } from './markets.ts';

const s = z.string().default('');
const id = z.string().default('');
export const Bullet = z.object({ id, text: z.string() });
export const Job = z.object({
  id,
  company: s,
  title: s,
  location: s,
  start: s,
  end: s,
  bullets: z.array(Bullet).default([]),
});
export const Study = z.object({
  id,
  school: s,
  degree: s,
  location: s,
  start: s,
  end: s,
  bullets: z.array(Bullet).default([]),
});
export const Project = z.object({
  id,
  name: s,
  role: s,
  start: s,
  end: s,
  bullets: z.array(Bullet).default([]),
});
export const Line = z.object({ id, label: s, text: s });
export const Profile = z.object({
  contact: z
    .object({ name: s, email: s, phone: s, location: s, links: z.array(z.string()).default([]) })
    .default({ name: '', email: '', phone: '', location: '', links: [] }),
  headline: s,
  summary: s,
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
    uiLanguage: z.enum(['es', 'en']).default('es'),
    cvLanguage: z.enum(['es', 'en']).default('es'),
    /** Antes era un solo país; se conserva para leer perfiles viejos. */
    market: z.string().default('cr'),
    /** Países o regiones donde busca: puede ser varios. */
    markets: z.array(z.enum(MARKET_IDS)).default([]),
    /** Días sin noticias para sugerir un seguimiento. 0 = no sugerir. */
    followUpDays: z.number().int().min(0).max(60).default(7),
  })
  .transform((c) => {
    const markets = c.markets.length ? c.markets : [legacyMarket(c.market)];
    return { ...c, markets, market: markets[0] };
  });
export type Config = z.infer<typeof Config>;
export const Goals = z.object({ targets: z.array(z.string()).default([]), notes: s });
export type Goals = z.infer<typeof Goals>;

const CvBullet = z.object({ id: z.string(), text: z.string(), evidence: z.array(z.string()).default([]) });
export const CvEntry = z.object({
  id: z.string(),
  org: s,
  role: s,
  location: s,
  dates: s,
  bullets: z.array(CvBullet).default([]),
});
export const CvSection = z.object({
  id: z.string(),
  key: z.string(),
  kind: z.enum(['text', 'entries', 'lines']),
  title: s,
  text: s,
  entries: z.array(CvEntry).default([]),
  lines: z.array(Line).default([]),
});
export const Cv = z.object({
  language: z.enum(['es', 'en']),
  template: z.string(),
  paper: z.enum(['Letter', 'A4']),
  scale: z.number().min(0.8).max(1.2).default(1),
  header: z.object({ name: s, headline: s, contact: s }),
  sections: z.array(CvSection),
  changes: z
    .array(z.object({ path: z.string(), before: z.string(), after: z.string(), reason: s, at: z.string() }))
    .default([]),
});
export type Cv = z.infer<typeof Cv>;
export type CvSection = z.infer<typeof CvSection>;

const ev = z.array(z.string()).default([]);
export const ImportResult = z.object({
  profile: Profile,
  conflicts: z.array(z.string()).default([]),
  questions: z.array(z.string()).default([]),
});
export const CareerResult = z.object({
  current: z.object({ title: z.string(), level: z.string(), summary: z.string(), evidence: ev }),
  fits: z.array(
    z.object({
      role: z.string(),
      group: z.enum(['ready', 'reachable', 'bridge', 'future']),
      why: z.string(),
      evidence: ev,
      missing: z.array(z.string()).default([]),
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
  questions: z.array(z.string()).default([]),
});
export const CvReviewResult = z.object({
  suggestions: z.array(
    z.object({
      path: z.string(),
      original: z.string(),
      proposed: z.string(),
      reason: z.string(),
      evidence: ev,
      requirements: z.array(z.string()).default([]),
    }),
  ),
  notes: z.array(z.string()).default([]),
});
export const JobMeta = z.object({ title: s, company: s, url: s, created: s });
export type JobMeta = z.infer<typeof JobMeta>;
export const JobResult = z.object({
  title: z.string(),
  company: z.string(),
  location: s,
  language: z.enum(['es', 'en']),
  seniority: s,
  summary: s,
  remote: z.object({
    mode: z.enum(['onsite', 'hybrid', 'remote', 'unknown']),
    regions: s,
    fitsMarket: z.enum(['yes', 'no', 'unknown']),
  }),
  salary: s,
  requirements: z.array(
    z.object({
      id: s,
      text: z.string(),
      kind: z.enum(['essential', 'nice']),
      status: z.enum(['meets', 'partial', 'missing', 'unknown']),
      evidence: ev,
      note: s,
    }),
  ),
  keywords: z.array(z.object({ term: z.string(), found: z.boolean() })).default([]),
  knockouts: z.array(z.string()).default([]),
  decision: z.object({ value: z.enum(['apply', 'referral', 'skip']), why: z.string() }),
});
export type JobResult = z.infer<typeof JobResult>;
export const MessagesResult = z.object({
  recruiter: z.string(),
  connection: s,
  coverLetter: z.string(),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
});
export type MessagesResult = z.infer<typeof MessagesResult>;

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
export const Application = z.object({
  appliedAt: s,
  channel: s,
  cvFile: s,
  steps: z
    .array(z.object({ id: z.string(), name: z.string(), category: z.enum(STEP_CATEGORIES), doneAt: s }))
    .default([]),
  current: z.number().int().min(0).default(0),
  next: z.object({ text: s, date: s }).default({ text: '', date: '' }),
  closed: z
    .object({ reason: z.enum(CLOSE_REASONS), at: z.string(), note: s })
    .nullable()
    .default(null),
  contacts: z.array(z.object({ id: z.string(), name: s, role: s, email: s, link: s })).default([]),
  events: z
    .array(z.object({ id: z.string(), at: z.string(), type: z.enum(EVENT_TYPES), text: s }))
    .default([]),
});
export type Application = z.infer<typeof Application>;
export type Stage = 'saved' | 'applied' | 'in_process' | 'offer' | 'closed';
export function stage(a: Application | null): Stage {
  if (!a) return 'saved';
  if (a.closed) return 'closed';
  if (!a.appliedAt) return 'saved';
  return a.steps[a.current]?.category ?? 'applied';
}
/** Espera para volver a aplicar: solo si la dijo la empresa o la decide la persona. */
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
  waitUntil: s,
  source: z.enum(['company', 'self', '']).default(''),
  note: s,
  website: s,
  careersUrl: s,
  watch: z.boolean().default(false),
  keywords: s,
  /** Calificación personal de 0 (sin calificar) a 5. */
  rating: z.number().int().min(0).max(5).default(0),
  notes: s,
  signals: z.array(z.enum(SIGNALS)).default([]),
  lastChecked: s,
  lastCount: z.number().int().default(0),
  lastError: s,
  seen: z.array(z.string()).default([]),
});
export const SavedSearch = z.object({
  id: z.string(),
  name: z.string(),
  keywords: z.string(),
  markets: z.array(z.string()).default([]),
  remote: z.boolean().default(false),
  notes: s,
});
export type SavedSearch = z.infer<typeof SavedSearch>;
export const CompanyResult = z.object({
  summary: z.string(),
  signals: z.array(z.object({ text: z.string(), level: z.enum(['low', 'medium', 'high']) })).default([]),
  verify: z.array(z.string()).default([]),
  questions: z.array(z.string()).default([]),
});
export type CompanyResult = z.infer<typeof CompanyResult>;

/** Historias para entrevistas (situación, tarea, acción, resultado), reutilizables. */
export const Story = z.object({
  id: z.string(),
  title: z.string(),
  situation: s,
  task: s,
  action: s,
  result: s,
  tags: s,
  evidence: z.array(z.string()).default([]),
  source: s,
});
export type Story = z.infer<typeof Story>;
/** Temas de mejora de la persona, vengan de donde vengan (entrevistas, análisis, coach). */
export const Growth = z.object({
  id: z.string(),
  topic: z.string(),
  detail: s,
  source: z.enum(['debrief', 'interview', 'career', 'coach', 'manual']).default('manual'),
  status: z.enum(['open', 'working', 'done']).default('open'),
  created: s,
});
export type Growth = z.infer<typeof Growth>;
export const CoachReply = z.object({
  reply: z.string(),
  proposals: z
    .array(z.object({ text: z.string(), basis: s, estimated: z.boolean().default(false), measure: s }))
    .default([]),
});
export type CoachReply = z.infer<typeof CoachReply>;
export type Company = z.infer<typeof Company>;
export const EmailRead = z.object({
  kind: z.enum(['rejection', 'interview', 'assessment', 'request', 'offer', 'acknowledgement', 'other']),
  says: z.string(),
  mayMean: z.array(z.object({ text: z.string(), confidence: z.enum(['low', 'medium', 'high']) })).default([]),
  cannotKnow: z.array(z.string()).default([]),
  suggestion: z.object({
    action: z.enum(['advance', 'close', 'none']),
    reason: z.enum([...CLOSE_REASONS, '']).default(''),
    note: s,
  }),
  waitMentioned: s,
  reply: z.object({ subject: s, body: s }),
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
  focus: z.array(z.string()).default([]),
  questions: z.array(
    z.object({
      id: s,
      question: z.string(),
      kind: z.enum(QUESTION_KINDS),
      level: z.enum(['basic', 'intermediate', 'advanced']).default('intermediate'),
      why: s,
      tips: s,
      evidence: ev,
      story: s,
    }),
  ),
  askThem: z.array(z.object({ question: z.string(), why: s })).default([]),
  prepare: z.array(z.object({ topic: z.string(), why: s, how: s })).default([]),
});
export type InterviewResult = z.infer<typeof InterviewResult>;
export const AnswerResult = z.object({
  strengths: z.array(z.string()).default([]),
  improve: z.array(z.string()).default([]),
  better: s,
  followUps: z.array(z.string()).default([]),
});
export type AnswerResult = z.infer<typeof AnswerResult>;
export const ProcessResult = z.object({
  steps: z.array(z.object({ name: z.string(), category: z.enum(STEP_CATEGORIES) })),
  note: s,
});
export type ProcessResult = z.infer<typeof ProcessResult>;
export const DebriefResult = z.object({
  summary: z.string(),
  asked: z
    .array(
      z.object({
        question: z.string(),
        how: z.enum(['good', 'ok', 'weak', 'unknown']).default('unknown'),
        note: s,
      }),
    )
    .default([]),
  wentWell: z.array(z.string()).default([]),
  improve: z.array(z.object({ point: z.string(), better: s })).default([]),
  nextSteps: z.array(z.string()).default([]),
  learned: z.array(z.string()).default([]),
  salary: s,
  followUp: z.object({ subject: s, body: s }).default({ subject: '', body: '' }),
});
export type DebriefResult = z.infer<typeof DebriefResult>;
export const MockResult = z.object({
  overall: z.string(),
  perQuestion: z.array(z.object({ question: z.string(), good: s, improve: s, better: s })).default([]),
  focus: z.array(z.string()).default([]),
});
export type MockResult = z.infer<typeof MockResult>;
export const OfferDetails = z.object({
  salary: z.number().nonnegative().nullable().default(null),
  currency: z.enum(['CRC', 'USD', 'EUR']).default('CRC'),
  period: z.enum(['month', 'year']).default('month'),
  bonus: s,
  benefits: s,
  mode: z.enum(['remote', 'hybrid', 'onsite', '']).default(''),
  start: s,
  deadline: s,
  notes: s,
  /** Calificación personal de 0 a 5 por criterio. */
  ratings: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
});
export type OfferDetails = z.infer<typeof OfferDetails>;
export const PatternsResult = z.object({
  patterns: z
    .array(
      z.object({
        finding: z.string(),
        jobs: z.array(z.string()).default([]),
        confidence: z.enum(['low', 'medium', 'high']),
      }),
    )
    .default([]),
  suggestions: z.array(z.object({ action: z.string(), why: s })).default([]),
  cannotConclude: z.array(z.string()).default([]),
});
export type PatternsResult = z.infer<typeof PatternsResult>;
export const MailResult = z.object({
  emails: z
    .array(
      z.object({
        jobId: s,
        company: s,
        subject: s,
        kind: z.enum([
          'rejection',
          'interview',
          'assessment',
          'request',
          'offer',
          'acknowledgement',
          'other',
        ]),
        summary: z.string(),
        action: z.enum(['advance', 'close', 'none']).default('none'),
        reason: z
          .enum(['', 'rejected', 'no_response', 'withdrawn', 'closed', 'accepted', 'declined', 'cancelled'])
          .default(''),
        date: s,
      }),
    )
    .default([]),
  note: s,
});
export type MailResult = z.infer<typeof MailResult>;
export const OffersResult = z.object({
  summary: z.string(),
  offers: z
    .array(
      z.object({
        jobId: z.string(),
        pros: z.array(z.string()).default([]),
        cons: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  questions: z.array(z.string()).default([]),
});
export type OffersResult = z.infer<typeof OffersResult>;
/** Lo que se guarda por vacante: preparación, práctica, notas y salario hablado. */
export const Interview = z.object({
  stage: s,
  context: s,
  prep: InterviewResult.nullable().default(null),
  answers: z
    .record(
      z.string(),
      z.object({ answer: z.string(), feedback: AnswerResult.nullable().default(null), at: s }),
    )
    .default({}),
  notes: s,
  salaryStated: s,
  offer: s,
  debriefs: z.array(z.object({ at: z.string(), stage: s, result: DebriefResult })).default([]),
  offerDetails: OfferDetails.nullable().default(null),
  mocks: z
    .array(
      z.object({
        at: z.string(),
        mode: s,
        items: z.array(z.object({ question: z.string(), answer: s, seconds: z.number().default(0) })),
        result: MockResult.nullable().default(null),
      }),
    )
    .default([]),
});
export type Interview = z.infer<typeof Interview>;

const num = z.number().nonnegative().nullable().default(null);
export const Money = {
  currency: z.enum(['CRC', 'USD', 'EUR']).default('CRC'),
  period: z.enum(['month', 'year']).default('month'),
  basis: z.enum(['gross', 'net']).default('gross'),
};
export const Salary = z.object({
  ...Money,
  minimum: num,
  target: num,
  opening: num,
  notes: s,
  references: z
    .array(
      z.object({
        id: z.string(),
        source: s,
        url: s,
        date: s,
        role: s,
        place: s,
        kind: z.enum(['base', 'total']).default('base'),
        low: num,
        high: num,
        ...Money,
        note: s,
      }),
    )
    .default([]),
});
export type Salary = z.infer<typeof Salary>;
export const SalaryResult = z.object({
  summary: z.string(),
  position: s,
  profileFit: s,
  toReach: z.array(z.object({ gap: z.string(), action: z.string() })).default([]),
  selling: z.array(z.object({ point: z.string(), evidence: ev })).default([]),
  script: z
    .array(z.object({ moment: z.enum(['early', 'number', 'offer', 'counter']), say: z.string() }))
    .default([]),
  compare: z.array(z.string()).default([]),
  missing: z.array(z.string()).default([]),
  cautions: z.array(z.string()).default([]),
});
export type SalaryResult = z.infer<typeof SalaryResult>;
export const LinkedinResult = z.object({
  differences: z
    .array(z.object({ field: z.string(), linkedin: z.string(), profile: z.string(), advice: z.string() }))
    .default([]),
  suggestions: z.array(
    z.object({ section: z.string(), original: s, proposed: z.string(), reason: z.string(), evidence: ev }),
  ),
  checklist: z.array(z.string()).default([]),
});
export const ExploreResult = z.object({
  note: s,
  roles: z.array(
    z.object({
      title: z.string(),
      aka: z.array(z.string()).default([]),
      trend: z.enum(['established', 'growing', 'emerging']),
      fit: z.enum(['strong', 'partial', 'stretch']),
      why: z.string(),
      evidence: ev,
      gaps: z.array(z.string()).default([]),
      keywords: z.array(z.string()).default([]),
      industries: z.array(z.string()).default([]),
      pitch: s,
    }),
  ),
});
export type ExploreResult = z.infer<typeof ExploreResult>;

/** Lo que un agente externo puede enviar. Es contenido no confiable: se guarda como texto y la persona decide. */
export const Proposal = z.object({
  person: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,60}$/)
    .optional(),
  title: z.string().trim().min(2).max(200),
  company: z.string().trim().max(200).default(''),
  location: z.string().trim().max(200).default(''),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((u) => !u || /^https?:\/\//.test(u), 'url debe empezar con http(s)://')
    .default(''),
  text: z.string().trim().min(80).max(50000),
  note: z.string().trim().max(2000).default(''),
  agent: z.string().trim().max(80).default('agente'),
});
export const InboxItem = Proposal.omit({ person: true }).extend({
  id: z.string(),
  receivedAt: z.string(),
  status: z.enum(['new', 'later', 'accepted', 'dismissed']).default('new'),
  jobId: z.string().default(''),
  duplicateOf: z.string().default(''),
});
export type InboxItem = z.infer<typeof InboxItem>;
export type CareerResult = z.infer<typeof CareerResult>;
export type LinkedinResult = z.infer<typeof LinkedinResult>;
export type Suggestion = z.infer<typeof CvReviewResult>['suggestions'][number] & { warnings: string[] };
export type Issue = { level: 'error' | 'warn' | 'info'; es: string; en: string };

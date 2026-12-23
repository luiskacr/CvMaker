import type { MessageKey, Translate } from './i18n.ts';
import type { Application } from './schema.ts';

type Category = Application['steps'][number]['category'];
type PipelineTemplate = { id: string; name: MessageKey; steps: [MessageKey, Category][] };

/** Step templates. Each application copies one and is edited on its own afterwards. Names are in src/locales. */
export const PIPELINES: PipelineTemplate[] = [
  {
    id: 'unknown',
    name: 'pipeline.unknown',
    steps: [
      ['pipeline.stepApplied', 'applied'],
      ['pipeline.stepOffer', 'offer'],
    ],
  },
  {
    id: 'general',
    name: 'pipeline.general',
    steps: [
      ['pipeline.stepApplied', 'applied'],
      ['pipeline.stepContact', 'in_process'],
      ['pipeline.stepHrInterview', 'in_process'],
      ['pipeline.stepInterview1', 'in_process'],
      ['pipeline.stepOffer', 'offer'],
    ],
  },
  {
    id: 'tech',
    name: 'pipeline.tech',
    steps: [
      ['pipeline.stepApplied', 'applied'],
      ['pipeline.stepHr', 'in_process'],
      ['pipeline.stepTechnicalTest', 'in_process'],
      ['pipeline.stepTechnicalInterview', 'in_process'],
      ['pipeline.stepManager', 'in_process'],
      ['pipeline.stepOffer', 'offer'],
    ],
  },
  {
    id: 'callcenter',
    name: 'pipeline.customerService',
    steps: [
      ['pipeline.stepApplied', 'applied'],
      ['pipeline.stepLanguageTest', 'in_process'],
      ['pipeline.stepInterview', 'in_process'],
      ['pipeline.stepOffer', 'offer'],
    ],
  },
  {
    id: 'management',
    name: 'pipeline.management',
    steps: [
      ['pipeline.stepContact', 'applied'],
      ['pipeline.stepHr', 'in_process'],
      ['pipeline.stepPanel', 'in_process'],
      ['pipeline.stepBusinessCase', 'in_process'],
      ['pipeline.stepLeadership', 'in_process'],
      ['pipeline.stepOffer', 'offer'],
    ],
  },
];

/** Steps that can be added with one click. */
export const QUICK_STEPS: MessageKey[] = [
  'pipeline.stepHrContact',
  'pipeline.stepHrInterview',
  'pipeline.stepTechnicalTest',
  'pipeline.stepLanguageTest',
  'pipeline.stepTechnicalInterview',
  'pipeline.stepManagerInterview',
  'pipeline.stepPanel',
  'pipeline.stepBusinessCase',
  'pipeline.stepAssessment',
  'pipeline.stepReferences',
];
const norm = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Merges a proposed process with what already happened: steps up to the current one are kept as they are. */
export function mergeSteps(
  current: Application['steps'],
  at: number,
  proposed: { name: string; category: Application['steps'][number]['category'] }[],
): Application['steps'] {
  const kept = current.slice(0, at + 1),
    seen = new Set(kept.map((s) => norm(s.name)));
  const rest = proposed
    .filter((p) => !seen.has(norm(p.name)) && p.category !== 'applied')
    .map((p) => ({ id: uid(), name: p.name, category: p.category, doneAt: '' }));
  return [...kept, ...rest];
}
/** Short random id for steps, events and contacts. */
export const uid = () => Math.random().toString(36).slice(2, 10);
/** Fresh steps from a template, named in the given language. */
export const stepsFrom = (template: string, t: Translate) =>
  (PIPELINES.find((p) => p.id === template) ?? PIPELINES[0]).steps.map(([name, category]) => ({
    id: uid(),
    name: t(name),
    category,
    doneAt: '',
  }));
/** Hours from `a` to `b` (ISO dates), or NaN if one is missing. */
export const hoursBetween = (a: string, b: string) =>
  a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 36e5 : NaN;

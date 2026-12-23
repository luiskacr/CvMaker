import type { Application } from './schema.ts';

type Tpl = {
  id: string;
  es: string;
  en: string;
  steps: [string, string, Application['steps'][number]['category']][];
};
/** Plantillas de pasos. Cada postulación copia una y luego se edita sola. */
export const PIPELINES: Tpl[] = [
  {
    id: 'unknown',
    es: 'Aún no lo sé',
    en: 'Not known yet',
    steps: [
      ['Enviada', 'Applied', 'applied'],
      ['Oferta', 'Offer', 'offer'],
    ],
  },
  {
    id: 'general',
    es: 'General',
    en: 'General',
    steps: [
      ['Enviada', 'Applied', 'applied'],
      ['Contacto', 'Contact', 'in_process'],
      ['Entrevista RR. HH.', 'HR interview', 'in_process'],
      ['Entrevista 1', 'Interview 1', 'in_process'],
      ['Oferta', 'Offer', 'offer'],
    ],
  },
  {
    id: 'tech',
    es: 'Técnica',
    en: 'Technical',
    steps: [
      ['Enviada', 'Applied', 'applied'],
      ['RR. HH.', 'HR', 'in_process'],
      ['Prueba técnica', 'Technical test', 'in_process'],
      ['Entrevista técnica', 'Technical interview', 'in_process'],
      ['Manager', 'Manager', 'in_process'],
      ['Oferta', 'Offer', 'offer'],
    ],
  },
  {
    id: 'callcenter',
    es: 'Call center',
    en: 'Call center',
    steps: [
      ['Enviada', 'Applied', 'applied'],
      ['Prueba de inglés', 'English test', 'in_process'],
      ['Entrevista', 'Interview', 'in_process'],
      ['Oferta', 'Offer', 'offer'],
    ],
  },
  {
    id: 'management',
    es: 'Gerencia',
    en: 'Management',
    steps: [
      ['Contacto', 'Contact', 'applied'],
      ['RR. HH.', 'HR', 'in_process'],
      ['Panel', 'Panel', 'in_process'],
      ['Caso de negocio', 'Business case', 'in_process'],
      ['Dirección', 'Leadership', 'in_process'],
      ['Oferta', 'Offer', 'offer'],
    ],
  },
];
/** Pasos que se pueden agregar con un toque. */
export const QUICK_STEPS: [string, string][] = [
  ['Contacto de RR. HH.', 'HR contact'],
  ['Entrevista con RR. HH.', 'HR interview'],
  ['Prueba técnica', 'Technical test'],
  ['Prueba de inglés', 'English test'],
  ['Entrevista técnica', 'Technical interview'],
  ['Entrevista con el manager', 'Manager interview'],
  ['Panel', 'Panel'],
  ['Caso de negocio', 'Business case'],
  ['Pruebas psicométricas', 'Assessment'],
  ['Referencias', 'References'],
];
const norm = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Une el proceso nuevo con lo ya vivido: los pasos hasta el actual no se tocan. */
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
export const uid = () => Math.random().toString(36).slice(2, 10);
export const stepsFrom = (tpl: string, lang: 'es' | 'en') =>
  (PIPELINES.find((p) => p.id === tpl) ?? PIPELINES[0]).steps.map(([es, en, category]) => ({
    id: uid(),
    name: lang === 'es' ? es : en,
    category,
    doneAt: '',
  }));
export const hoursBetween = (a: string, b: string) =>
  a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 36e5 : NaN;

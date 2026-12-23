import type { Translate } from './i18n.ts';

/** A CV layout. `ats` says how safely applicant tracking systems read it. Names live in src/locales (templates.*). */
export type Template = {
  id: string;
  ats: 'max' | 'high' | 'risk';
  order: string[];
  font: 'Times New Roman' | 'Georgia' | 'Arial';
  size: number;
  align: 'left' | 'center';
  accent: string;
  inlineDates?: boolean;
  roleFirst?: boolean;
  rule?: boolean;
  upper?: boolean;
  columns?: boolean;
  titleCenter?: boolean;
};
const standardOrder = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'certifications',
  'languages',
];
const educationFirst = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'languages',
];

/** Our own designs. "Harvard", "Tech" and "European" are inspired by well-known styles; they are not official files. */
export const TEMPLATES: Template[] = [
  {
    id: 'simple',
    ats: 'max',
    order: standardOrder,
    font: 'Arial',
    size: 10.5,
    align: 'left',
    accent: '#000000',
    inlineDates: true,
    roleFirst: true,
  },
  {
    id: 'harvard',
    ats: 'high',
    order: educationFirst,
    font: 'Times New Roman',
    size: 11,
    align: 'center',
    accent: '#000000',
    titleCenter: true,
  },
  {
    id: 'classic',
    ats: 'high',
    order: standardOrder,
    font: 'Arial',
    size: 10.5,
    align: 'left',
    accent: '#000000',
    roleFirst: true,
    rule: true,
    upper: true,
  },
  {
    id: 'tech',
    ats: 'high',
    order: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages'],
    font: 'Times New Roman',
    size: 10.5,
    align: 'center',
    accent: '#000000',
    roleFirst: true,
    rule: true,
  },
  {
    id: 'modern',
    ats: 'high',
    order: standardOrder,
    font: 'Arial',
    size: 10,
    align: 'left',
    accent: '#1d5f8a',
    roleFirst: true,
  },
  {
    id: 'hybrid',
    ats: 'high',
    order: ['summary', 'skills', 'certifications', 'experience', 'projects', 'education', 'languages'],
    font: 'Arial',
    size: 10.5,
    align: 'left',
    accent: '#34495e',
    roleFirst: true,
    rule: true,
  },
  {
    id: 'executive',
    ats: 'high',
    order: ['summary', 'experience', 'education', 'certifications', 'skills', 'languages', 'projects'],
    font: 'Georgia',
    size: 10.5,
    align: 'left',
    accent: '#1f2f46',
    roleFirst: true,
    rule: true,
  },
  {
    id: 'entry',
    ats: 'high',
    order: ['summary', 'languages', 'education', 'skills', 'experience', 'projects', 'certifications'],
    font: 'Arial',
    size: 11,
    align: 'center',
    accent: '#000000',
    roleFirst: true,
    rule: true,
  },
  {
    id: 'europe',
    ats: 'high',
    order: ['summary', 'experience', 'education', 'languages', 'skills', 'certifications', 'projects'],
    font: 'Arial',
    size: 10,
    align: 'left',
    accent: '#24478f',
    roleFirst: true,
    rule: true,
  },
  {
    id: 'columns',
    ats: 'risk',
    order: standardOrder,
    font: 'Arial',
    size: 9.5,
    align: 'left',
    accent: '#285e50',
    roleFirst: true,
    columns: true,
  },
];
/** The template with that id; unknown ids fall back to Harvard. */
export const getTemplate = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[1];
/** Sections that go in the side column of two-column templates. */
export const SIDE_SECTIONS = ['skills', 'languages', 'certifications'];

const camel = (id: string) => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
/** Display name and "when to use it" text of a template in the interface language. */
export const templateName = (id: string, t: Translate) => t(`templates.${camel(id)}Name` as never);
export const templateUse = (id: string, t: Translate) => t(`templates.${camel(id)}Use` as never);

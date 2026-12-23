export type Template = {
  id: string;
  es: string;
  en: string;
  ats: 'max' | 'high' | 'risk';
  useEs: string;
  useEn: string;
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
const std = ['summary', 'experience', 'projects', 'education', 'skills', 'certifications', 'languages'];
const edu = ['summary', 'education', 'experience', 'projects', 'skills', 'certifications', 'languages'];

/** Diseños propios. "Harvard", "Tech" y "Europea" se inspiran en estilos conocidos; no son archivos oficiales. */
export const TEMPLATES: Template[] = [
  {
    id: 'simple',
    es: 'Máxima compatibilidad',
    en: 'Maximum compatibility',
    ats: 'max',
    useEs: 'Portales viejos o dudas con el ATS',
    useEn: 'Old portals or unknown ATS',
    order: std,
    font: 'Arial',
    size: 10.5,
    align: 'left',
    accent: '#000000',
    inlineDates: true,
    roleFirst: true,
  },
  {
    id: 'harvard',
    es: 'Harvard',
    en: 'Harvard',
    ats: 'high',
    useEs: 'Corporativo, finanzas, consultoría',
    useEn: 'Corporate, finance, consulting',
    order: edu,
    font: 'Times New Roman',
    size: 11,
    align: 'center',
    accent: '#000000',
    titleCenter: true,
  },
  {
    id: 'classic',
    es: 'Clásica cronológica',
    en: 'Classic chronological',
    ats: 'high',
    useEs: 'La opción general para casi todo',
    useEn: 'The general choice for most roles',
    order: std,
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
    es: 'Tech compacta',
    en: 'Compact tech',
    ats: 'high',
    useEs: 'Software e ingeniería',
    useEn: 'Software and engineering',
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
    es: 'Moderna',
    en: 'Modern',
    ats: 'high',
    useEs: 'Producto, marketing, startups',
    useEn: 'Product, marketing, startups',
    order: std,
    font: 'Arial',
    size: 10,
    align: 'left',
    accent: '#1d5f8a',
    roleFirst: true,
  },
  {
    id: 'hybrid',
    es: 'Híbrida',
    en: 'Hybrid',
    ats: 'high',
    useEs: 'Cambio de carrera o vuelta al trabajo',
    useEn: 'Career change or return to work',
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
    es: 'Ejecutiva',
    en: 'Executive',
    ats: 'high',
    useEs: 'Manager, gerencia y dirección',
    useEn: 'Manager and director roles',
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
    es: 'Primer empleo',
    en: 'Entry level',
    ats: 'high',
    useEs: 'Call center, prácticas, recién graduados',
    useEn: 'Call center, internships, graduates',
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
    es: 'Europea',
    en: 'European',
    ats: 'high',
    useEs: 'Vacantes de Europa, en A4',
    useEn: 'European vacancies, A4',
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
    es: 'Dos columnas',
    en: 'Two columns',
    ats: 'risk',
    useEs: 'Enviar directo a una persona; evitar en portales',
    useEn: 'Send directly to a person; avoid on portals',
    order: std,
    font: 'Arial',
    size: 9.5,
    align: 'left',
    accent: '#285e50',
    roleFirst: true,
    columns: true,
  },
];
export const getTemplate = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[1];
export const SIDE = ['skills', 'languages', 'certifications'];

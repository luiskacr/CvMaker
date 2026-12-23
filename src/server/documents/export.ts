/** Exports CVs and letters to PDF, DOCX or Markdown, and checks that the result reads correctly. */
import { message } from '../../core/i18n.ts';
import { letterMarkdown, letterTexts } from '../../core/letter.ts';
import { checkFile, type Check } from '../../core/file-checks.ts';
import { cvMarkdown } from '../../core/render.ts';
import type { Cv, Letter } from '../../core/schema.ts';
import { UserError } from '../errors.ts';
import { cvToDocx, docxText, letterToDocx } from './docx.ts';
import { cvToPdf, letterToPdf, pdfText } from './pdf.ts';

export const EXPORT_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown; charset=utf-8',
} as const;
export type ExportFormat = keyof typeof EXPORT_TYPES;

export function assertFormat(format: unknown): asserts format is ExportFormat {
  if (typeof format !== 'string' || !Object.hasOwn(EXPORT_TYPES, format)) {
    throw new UserError('errors.invalidFormat');
  }
}

export type ExportResult = { data: Uint8Array; checks: Check[] };

export async function exportCv(cv: Cv, format: ExportFormat): Promise<ExportResult> {
  if (format === 'md') return { data: new TextEncoder().encode(cvMarkdown(cv)), checks: [] };
  if (format === 'pdf') {
    const data = await cvToPdf(cv);
    const read = await pdfText(data);
    return { data, checks: checkFile(cv, read.text, data.length, read.pages) };
  }
  const data = await cvToDocx(cv);
  return { data, checks: checkFile(cv, await docxText(data), data.length, null, true) };
}

export async function exportLetter(letter: Letter, format: ExportFormat): Promise<ExportResult> {
  if (format === 'md') return { data: new TextEncoder().encode(letterMarkdown(letter)), checks: [] };
  const data = format === 'pdf' ? await letterToPdf(letter) : await letterToDocx(letter);
  const text = format === 'pdf' ? (await pdfText(data)).text : await docxText(data);
  const normalize = (x: string) => x.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const haystack = normalize(text);
  const missing = letterTexts(letter).filter((x) => !haystack.includes(normalize(x)));
  const ok = !missing.length;
  return {
    data,
    checks: [
      {
        ok,
        critical: true,
        ...(ok
          ? message('checks.allReadable')
          : message('checks.unreadable', { texts: missing.slice(0, 2).join(' / ') })),
      },
    ],
  };
}

/** "José Pérez" → "Jose-Perez", for readable export file names. */
export const titleSlug = (slugged: string) =>
  slugged
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('-');

/** The timestamp is only for uniqueness on disk; downloads drop it. */
export const downloadName = (file: string) => file.replace(/-\d{8}-\d{6}-\d{3}(?=\.)/, '');

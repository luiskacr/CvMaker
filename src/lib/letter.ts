import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import { z } from 'zod';
import { getTemplate } from './templates.ts';

/** Carta de presentación: mismo encabezado y tipografía que el CV, texto libre editable. */
export const Letter = z.object({
  kind: z.literal('letter'),
  language: z.enum(['es', 'en']).default('es'),
  template: z.string().default('classic'),
  paper: z.enum(['Letter', 'A4']).default('Letter'),
  header: z.object({ name: z.string().default(''), contact: z.string().default('') }),
  date: z.string().default(''),
  recipient: z.string().default(''),
  subject: z.string().default(''),
  body: z.string().default(''),
  closing: z.string().default(''),
  signature: z.string().default(''),
});
export type Letter = z.infer<typeof Letter>;

const esc = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const paras = (t: string) =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

export function letterCss(l: Letter): string {
  const tp = getTemplate(l.template),
    font = `"${tp.font}",${tp.font === 'Arial' ? 'Helvetica,sans-serif' : 'serif'}`;
  return `.letter{font:11pt/1.5 ${font};color:#111}.letter p{margin:0 0 10pt;white-space:pre-line}.letter header{margin-bottom:18pt;text-align:${tp.align}}
.letter h1{font-size:20pt;margin:0;color:${tp.accent}}.letter .contact{font-size:10pt}.letter .meta{margin-bottom:14pt}.letter .subject{font-weight:700}`;
}
export function renderLetter(l: Letter): string {
  return `<article class="letter" lang="${l.language}"><header><h1>${esc(l.header.name)}</h1><p class="contact">${esc(l.header.contact)}</p></header>
<div class="meta">${[l.date, l.recipient]
    .filter(Boolean)
    .map((x) => `<p>${esc(x)}</p>`)
    .join('')}${l.subject ? `<p class="subject">${esc(l.subject)}</p>` : ''}</div>
${paras(l.body)
  .map((p) => `<p>${esc(p)}</p>`)
  .join(
    '',
  )}${l.closing ? `<p>${esc(l.closing)}</p>` : ''}${l.signature ? `<p>${esc(l.signature)}</p>` : ''}</article>`;
}
export const letterPage = (l: Letter) =>
  `<!doctype html><html lang="${l.language}"><head><meta charset="utf-8"><title>${esc(l.header.name)} - Carta</title><style>@page{size:${l.paper};margin:0.9in}body{margin:0}${letterCss(l)}</style></head><body>${renderLetter(l)}</body></html>`;
export const letterTexts = (l: Letter) =>
  [
    l.header.name,
    l.header.contact,
    l.date,
    l.recipient,
    l.subject,
    ...paras(l.body),
    l.closing,
    l.signature,
  ].filter((x) => x.trim());
export const letterMarkdown = (l: Letter) =>
  [
    `# ${l.header.name}`,
    l.header.contact,
    l.date,
    l.recipient,
    l.subject && `**${l.subject}**`,
    ...paras(l.body),
    l.closing,
    l.signature,
  ]
    .filter(Boolean)
    .join('\n\n') + '\n';
export async function letterDocx(l: Letter): Promise<Uint8Array> {
  const tp = getTemplate(l.template),
    p = (t: string, o: { bold?: boolean; size?: number } = {}) =>
      new Paragraph({
        spacing: { after: 160 },
        children: t.split('\n').map((x, i) => new TextRun({ text: x, break: i ? 1 : undefined, ...o })),
      });
  const doc = new Document({
    styles: { default: { document: { run: { font: tp.font, size: 22 } } } },
    sections: [
      {
        properties: {
          page: {
            size: l.paper === 'A4' ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 },
            margin: { top: 1296, bottom: 1296, left: 1296, right: 1296 },
          },
        },
        children: [
          new Paragraph({
            alignment: tp.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
            children: [new TextRun({ text: l.header.name, bold: true, size: 40, color: tp.accent.slice(1) })],
          }),
          p(l.header.contact, { size: 20 }),
          ...[l.date, l.recipient].filter(Boolean).map((x) => p(x)),
          ...(l.subject ? [p(l.subject, { bold: true })] : []),
          ...paras(l.body).map((x) => p(x)),
          ...[l.closing, l.signature].filter(Boolean).map((x) => p(x)),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

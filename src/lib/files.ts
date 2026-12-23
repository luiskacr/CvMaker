import { unzipSync, strFromU8 } from 'fflate';
import mammoth from 'mammoth';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
} from 'docx';
import { chromium, type Browser } from 'playwright-core';
import { extractText, getDocumentProxy } from 'unpdf';
import type { Cv } from './schema.ts';
import { pageHtml } from './render.ts';
import { getTemplate } from './templates.ts';

export class UserError extends Error {}

export async function pdfText(data: Uint8Array) {
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { text, totalPages } = await extractText(pdf, { mergePages: false });
  return { text: text.join('\n'), pages: totalPages };
}
export const docxText = async (data: Uint8Array) =>
  (await mammoth.extractRawText({ buffer: Buffer.from(data) })).value;

// Solo datos del perfil: nunca mensajes ni contactos.
const LINKEDIN = [
  'Profile.csv',
  'Positions.csv',
  'Education.csv',
  'Skills.csv',
  'Certifications.csv',
  'Languages.csv',
  'Projects.csv',
];

export async function readUpload(name: string, data: Uint8Array): Promise<string> {
  const ext = name.toLowerCase().split('.').pop();
  let text = '';
  try {
    if (ext === 'pdf') text = (await pdfText(data)).text;
    else if (ext === 'docx') text = await docxText(data);
    else if (ext === 'zip') {
      const base = (n: string) => n.split('/').pop() ?? '';
      const files = unzipSync(data, {
        filter: (f) => LINKEDIN.includes(base(f.name)) && f.originalSize < 5e6,
      });
      text = Object.entries(files)
        .map(([n, d]) => `## ${base(n)}\n${strFromU8(d)}`)
        .join('\n\n');
    } else if (['txt', 'md', 'csv'].includes(ext ?? '')) text = new TextDecoder().decode(data);
    else
      throw new UserError(
        'Use PDF, DOCX, TXT, MD, CSV o el ZIP de LinkedIn. / Use PDF, DOCX, TXT, MD, CSV or the LinkedIn ZIP.',
      );
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError('No se pudo abrir el archivo. / The file could not be opened.');
  }
  if (text.trim().length < 30)
    throw new UserError(
      'No se encontró texto. Si es un escaneo, pegue el contenido. / No text found. If it is a scan, paste the content.',
    );
  return text;
}

async function launch(): Promise<Browser> {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel });
    } catch {
      /* probar el siguiente */
    }
  }
  throw new UserError(
    'Para crear el PDF instale Google Chrome o Microsoft Edge. / Install Google Chrome or Microsoft Edge to create the PDF.',
  );
}

export const makePdf = (cv: Cv) => htmlPdf(pageHtml(cv));
export async function htmlPdf(html: string): Promise<Uint8Array> {
  const browser = await launch();
  try {
    const page = await (await browser.newContext({ javaScriptEnabled: false, offline: true })).newPage();
    await page.setContent(html);
    return new Uint8Array(await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true }));
  } finally {
    await browser.close();
  }
}

/** Siempre de una columna, incluso con la plantilla de dos columnas. */
export async function makeDocx(cv: Cv): Promise<Uint8Array> {
  const t = getTemplate(cv.template),
    size = Math.round(t.size * cv.scale * 2),
    color = t.accent.slice(1);
  const width = (cv.paper === 'A4' ? 11906 : 12240) - 936 * 2;
  const align = t.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;
  const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) =>
    text.split('\n').map((x, i) => new TextRun({ text: x, break: i ? 1 : undefined, ...o }));
  const row = (l: string, r: string, o: { bold?: boolean; italics?: boolean }) =>
    new Paragraph({
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: width }],
      children: [...run(l, o), ...(r ? run(`\t${r}`) : [])],
    });
  const body: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: align,
      children: run(cv.header.name, { bold: true, size: Math.round(size * 1.9), color }),
    }),
    ...[cv.header.headline, cv.header.contact]
      .filter(Boolean)
      .map((x) => new Paragraph({ alignment: align, children: run(x) })),
  ];
  for (const s of cv.sections) {
    if (s.title)
      body.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          keepNext: true,
          spacing: { before: 180, after: 60 },
          alignment: t.titleCenter ? AlignmentType.CENTER : AlignmentType.LEFT,
          border: t.rule ? { bottom: { style: BorderStyle.SINGLE, size: 4, color, space: 1 } } : undefined,
          children: run(t.upper ? s.title.toUpperCase() : s.title, {
            bold: true,
            size: Math.round(size * 1.12),
            color,
          }),
        }),
      );
    if (s.kind === 'text') body.push(new Paragraph({ children: run(s.text) }));
    if (s.kind === 'lines')
      for (const l of s.lines)
        body.push(
          new Paragraph({
            children: [...run(l.label + (l.label && l.text ? ': ' : ''), { bold: true }), ...run(l.text)],
          }),
        );
    if (s.kind === 'entries')
      for (const e of s.entries) {
        if (t.inlineDates) {
          body.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: 80 },
              children: run([e.role, e.org, e.location].filter(Boolean).join(', '), { bold: true }),
            }),
          );
          if (e.dates) body.push(new Paragraph({ keepNext: true, children: run(e.dates) }));
        } else {
          const rows = t.roleFirst
            ? [
                [e.role, e.dates],
                [e.org, e.location],
              ]
            : [
                [e.org, e.location],
                [e.role, e.dates],
              ];
          rows.forEach(([l, r], i) => {
            if (l || r) body.push(row(l, r, i ? { italics: !t.roleFirst } : { bold: true }));
          });
        }
        for (const b of e.bullets)
          if (b.text.trim())
            body.push(new Paragraph({ numbering: { reference: 'b', level: 0 }, children: run(b.text) }));
      }
  }
  const doc = new Document({
    title: `${cv.header.name} - CV`,
    creator: cv.header.name,
    styles: {
      default: {
        document: {
          run: { font: t.font, size, language: { value: cv.language === 'es' ? 'es-CR' : 'en-US' } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'b',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 300, hanging: 220 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: cv.paper === 'A4' ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 },
            margin: { top: 936, bottom: 936, left: 936, right: 936 },
          },
        },
        children: body,
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

/** Word documents. DOCX CVs are always one column, even with the two-column template, so ATSs read them. */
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
import mammoth from 'mammoth';
import { languageInfo } from '../../core/i18n.ts';
import { paragraphs } from '../../core/letter.ts';
import type { Cv, Letter } from '../../core/schema.ts';
import { getTemplate } from '../../core/templates.ts';

export const docxText = async (data: Uint8Array) =>
  (await mammoth.extractRawText({ buffer: Buffer.from(data) })).value;

/** Page sizes in twips (1/1440 inch). */
const PAGE = { A4: { width: 11906, height: 16838 }, Letter: { width: 12240, height: 15840 } } as const;

type RunStyle = { bold?: boolean; italics?: boolean; size?: number; color?: string };
/** Text runs that keep line breaks. */
const runs = (text: string, style: RunStyle = {}) =>
  text.split('\n').map((line, i) => new TextRun({ text: line, break: i ? 1 : undefined, ...style }));

export async function cvToDocx(cv: Cv): Promise<Uint8Array> {
  const t = getTemplate(cv.template);
  const size = Math.round(t.size * cv.scale * 2); // half-points
  const color = t.accent.slice(1);
  const margin = 936;
  const width = PAGE[cv.paper].width - margin * 2;
  const align = t.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;

  /** A line with text on the left and, after a right tab, more text on the right (e.g. dates). */
  const row = (left: string, right: string, style: RunStyle) =>
    new Paragraph({
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: width }],
      children: [...runs(left, style), ...(right ? runs(`\t${right}`) : [])],
    });

  const body: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: align,
      children: runs(cv.header.name, { bold: true, size: Math.round(size * 1.9), color }),
    }),
    ...[cv.header.headline, cv.header.contact]
      .filter(Boolean)
      .map((x) => new Paragraph({ alignment: align, children: runs(x) })),
  ];

  for (const s of cv.sections) {
    if (s.title) {
      body.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          keepNext: true,
          spacing: { before: 180, after: 60 },
          alignment: t.titleCenter ? AlignmentType.CENTER : AlignmentType.LEFT,
          border: t.rule ? { bottom: { style: BorderStyle.SINGLE, size: 4, color, space: 1 } } : undefined,
          children: runs(t.upper ? s.title.toUpperCase() : s.title, {
            bold: true,
            size: Math.round(size * 1.12),
            color,
          }),
        }),
      );
    }
    if (s.kind === 'text') body.push(new Paragraph({ children: runs(s.text) }));
    if (s.kind === 'lines') {
      for (const l of s.lines) {
        const label = l.label + (l.label && l.text ? ': ' : '');
        body.push(new Paragraph({ children: [...runs(label, { bold: true }), ...runs(l.text)] }));
      }
    }
    if (s.kind === 'entries') {
      for (const e of s.entries) {
        if (t.inlineDates) {
          const title = [e.role, e.org, e.location].filter(Boolean).join(', ');
          body.push(
            new Paragraph({ keepNext: true, spacing: { before: 80 }, children: runs(title, { bold: true }) }),
          );
          if (e.dates) body.push(new Paragraph({ keepNext: true, children: runs(e.dates) }));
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
          rows.forEach(([left, right], i) => {
            if (left || right) body.push(row(left, right, i ? { italics: !t.roleFirst } : { bold: true }));
          });
        }
        for (const b of e.bullets) {
          if (b.text.trim())
            body.push(
              new Paragraph({ numbering: { reference: 'bullet', level: 0 }, children: runs(b.text) }),
            );
        }
      }
    }
  }

  const doc = new Document({
    title: `${cv.header.name} - CV`,
    creator: cv.header.name,
    styles: {
      default: {
        document: {
          run: { font: t.font, size, language: { value: languageInfo(cv.language).locale } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'bullet',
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
            size: PAGE[cv.paper],
            margin: { top: margin, bottom: margin, left: margin, right: margin },
          },
        },
        children: body,
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

export async function letterToDocx(l: Letter): Promise<Uint8Array> {
  const t = getTemplate(l.template);
  const margin = 1296;
  const p = (text: string, style: RunStyle = {}) =>
    new Paragraph({ spacing: { after: 160 }, children: runs(text, style) });
  const doc = new Document({
    styles: { default: { document: { run: { font: t.font, size: 22 } } } },
    sections: [
      {
        properties: {
          page: { size: PAGE[l.paper], margin: { top: margin, bottom: margin, left: margin, right: margin } },
        },
        children: [
          new Paragraph({
            alignment: t.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
            children: [new TextRun({ text: l.header.name, bold: true, size: 40, color: t.accent.slice(1) })],
          }),
          p(l.header.contact, { size: 20 }),
          ...[l.date, l.recipient].filter(Boolean).map((x) => p(x)),
          ...(l.subject ? [p(l.subject, { bold: true })] : []),
          ...paragraphs(l.body).map((x) => p(x)),
          ...[l.closing, l.signature].filter(Boolean).map((x) => p(x)),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

/** Cover letter rendering: HTML (editor and PDF), Markdown and the texts used to verify exports. */
import { escapeHtml } from './render.ts';
import type { Letter, Profile } from './schema.ts';
import { getTemplate } from './templates.ts';
import { languageInfo, translator, type Lang } from './i18n.ts';

/** Paragraphs are separated by blank lines. */
export const paragraphs = (t: string) =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

export function letterCss(l: Letter): string {
  const tp = getTemplate(l.template);
  const font = `"${tp.font}",${tp.font === 'Arial' ? 'Helvetica,sans-serif' : 'serif'}`;
  return `.letter{font:11pt/1.5 ${font};color:#111}.letter p{margin:0 0 10pt;white-space:pre-line}.letter header{margin-bottom:18pt;text-align:${tp.align}}
.letter h1{font-size:20pt;margin:0;color:${tp.accent}}.letter .contact{font-size:10pt}.letter .meta{margin-bottom:14pt}.letter .subject{font-weight:700}`;
}

export function renderLetter(l: Letter): string {
  const p = (t: string, cls = '') => `<p${cls ? ` class="${cls}"` : ''}>${escapeHtml(t)}</p>`;
  const meta =
    [l.date, l.recipient]
      .filter(Boolean)
      .map((x) => p(x))
      .join('') + (l.subject ? p(l.subject, 'subject') : '');
  const body = paragraphs(l.body)
    .map((x) => p(x))
    .join('');
  const end = [l.closing, l.signature]
    .filter(Boolean)
    .map((x) => p(x))
    .join('');
  return `<article class="letter" lang="${l.language}"><header><h1>${escapeHtml(l.header.name)}</h1>${p(l.header.contact, 'contact')}</header>
<div class="meta">${meta}</div>
${body}${end}</article>`;
}

export const letterPageHtml = (l: Letter) =>
  `<!doctype html><html lang="${l.language}"><head><meta charset="utf-8"><title>${escapeHtml(l.header.name)} - Letter</title><style>@page{size:${l.paper};margin:0.9in}body{margin:0}${letterCss(l)}</style></head><body>${renderLetter(l)}</body></html>`;

/** Every text of the letter, to check that an exported file contains all of it. */
export const letterTexts = (l: Letter) =>
  [
    l.header.name,
    l.header.contact,
    l.date,
    l.recipient,
    l.subject,
    ...paragraphs(l.body),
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
    ...paragraphs(l.body),
    l.closing,
    l.signature,
  ]
    .filter(Boolean)
    .join('\n\n') + '\n';

/** A new letter with the person's header, today's date and a closing in the right language. */
export function newLetter(
  profile: Profile,
  lang: Lang,
  extra: Partial<Pick<Letter, 'recipient' | 'subject' | 'body'>> = {},
): Letter {
  const c = profile.contact;
  return {
    kind: 'letter',
    language: lang,
    template: 'classic',
    paper: 'Letter',
    header: { name: c.name, contact: [c.location, c.phone, c.email].filter(Boolean).join(' | ') },
    date: new Date().toLocaleDateString(languageInfo(lang).locale, { dateStyle: 'long' }),
    recipient: '',
    subject: '',
    body: '',
    closing: translator(lang)('cv.letterClosing'),
    signature: c.name,
    ...extra,
  };
}

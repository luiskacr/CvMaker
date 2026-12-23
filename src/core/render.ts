/**
 * The only CV HTML generator. The editor and the PDF both use it, so what the person edits
 * is exactly what gets exported.
 */
import type { Cv, CvSection } from './schema.ts';
import { getTemplate, SIDE_SECTIONS } from './templates.ts';

export const escapeHtml = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** CV markup. With `editable`, every text becomes contenteditable and carries its `data-path`. */
export function renderCv(cv: Cv, editable = false): string {
  const t = getTemplate(cv.template);
  const field = (path: string, text: string, cls = '', tag = 'span') => {
    if (!editable && !text.trim()) return '';
    const attrs = editable
      ? ` contenteditable="plaintext-only" spellcheck="true" data-path="${escapeHtml(path)}"`
      : '';
    return `<${tag}${cls ? ` class="${cls}"` : ''}${attrs}>${escapeHtml(text)}</${tag}>`;
  };
  const join = (parts: string[], separator: string) =>
    parts.filter(Boolean).join(`<span class="sep">${separator}</span>`);

  const entry = (s: CvSection, e: CvSection['entries'][number]) => {
    const q = `s.${s.id}.e.${e.id}`;
    const org = field(`${q}.org`, e.org, t.roleFirst ? '' : 'b');
    const role = field(`${q}.role`, e.role, t.roleFirst ? 'b' : 'i');
    const location = field(`${q}.location`, e.location);
    const dates = field(`${q}.dates`, e.dates);
    const [left1, left2] = t.roleFirst ? [role, org] : [org, role];
    const [right1, right2] = t.roleFirst ? [dates, location] : [location, dates];
    const row = (l: string, r: string) =>
      l || r ? `<div class="row"><div>${l}</div><div class="right">${r}</div></div>` : '';
    const head = t.inlineDates
      ? `<p>${join([role, org, location], ', ')}</p><p>${dates}</p>`
      : row(left1, right1) + row(left2, right2);
    const list = e.bullets.map((b) => field(`${q}.b.${b.id}`, b.text, '', 'li')).join('');
    return `<div class="entry"><div class="head">${head}</div>${list ? `<ul>${list}</ul>` : ''}</div>`;
  };

  const section = (s: CvSection) => {
    const p = `s.${s.id}`;
    const body =
      s.kind === 'text'
        ? field(`${p}.text`, s.text, '', 'p')
        : s.kind === 'lines'
          ? s.lines
              .map(
                (l) =>
                  `<p class="line">${join([field(`${p}.l.${l.id}.label`, l.label, 'b'), field(`${p}.l.${l.id}.text`, l.text)], ': ')}</p>`,
              )
              .join('')
          : s.entries.map((e) => entry(s, e)).join('');
    return `<section>${field(`${p}.title`, s.title, '', 'h2')}${body}</section>`;
  };

  const header = `<header>${field('header.name', cv.header.name, '', 'h1')}${field('header.headline', cv.header.headline, 'headline', 'p')}${field('header.contact', cv.header.contact, 'contact', 'p')}</header>`;
  const isSide = (s: CvSection) => SIDE_SECTIONS.includes(s.key);
  const main = cv.sections
    .filter((s) => !t.columns || !isSide(s))
    .map(section)
    .join('');
  const side = t.columns ? cv.sections.filter(isSide).map(section).join('') : '';
  const body = t.columns ? `<div class="cols"><div>${main}</div><div class="side">${side}</div></div>` : main;
  return `<article class="cv" lang="${cv.language}">${header}${body}</article>`;
}

/** Template styles. `scope` prefixes every selector so the editor can show several CVs on one page. */
export function cvCss(cv: Cv, scope = ''): string {
  const t = getTemplate(cv.template);
  const pt = (n: number) => `${(n * cv.scale).toFixed(2)}pt`;
  const font = `"${t.font}",${t.font === 'Arial' ? 'Helvetica,sans-serif' : 'serif'}`;
  const css = `.cv{font:${pt(t.size)}/1.32 ${font};color:#111;overflow-wrap:anywhere}
.cv *{box-sizing:border-box}.cv p,.cv ul,.cv h1,.cv h2{margin:0;padding:0}
.cv header{text-align:${t.align};margin-bottom:${pt(8)}}
.cv h1{font-size:${pt(t.size * 1.9)};line-height:1.2;color:${t.accent};font-weight:700}
.cv .headline{font-size:${pt(t.size * 1.1)}}.cv .contact{font-size:${pt(t.size * 0.95)}}
.cv section{margin-top:${pt(9)}}
.cv h2{font-size:${pt(t.size * 1.12)};color:${t.accent};font-weight:700;margin-bottom:${pt(3)};break-after:avoid;text-align:${t.titleCenter ? 'center' : 'left'};${t.rule ? `border-bottom:1px solid ${t.accent};` : ''}${t.upper ? 'text-transform:uppercase;' : ''}}
.cv .entry{margin-bottom:${pt(6)}}.cv .head{break-inside:avoid;break-after:avoid}
.cv .row{display:flex;justify-content:space-between;gap:12pt}.cv .right{text-align:right;flex:0 0 auto;max-width:45%}
.cv .b{font-weight:700}.cv .i{font-style:italic}
.cv .sep{white-space:pre}.cv ul{padding-left:15pt;list-style:disc}.cv li{margin-top:${pt(1.5)};break-inside:avoid}
.cv .text,.cv p{white-space:pre-line}
.cv .cols{display:grid;grid-template-columns:2.2fr 1fr;gap:20pt}.cv .cols section:first-child{margin-top:0}.cv .side{border-left:1px solid #ccc;padding-left:12pt}`;
  return scope ? css.replaceAll('.cv', `${scope} .cv`) : css;
}

export const PAGE_MARGIN = '0.65in';

/** Full HTML page for printing the CV to PDF. */
export const cvPageHtml = (cv: Cv) =>
  `<!doctype html><html lang="${cv.language}"><head><meta charset="utf-8"><title>${escapeHtml(cv.header.name)} - CV</title><style>@page{size:${cv.paper};margin:${PAGE_MARGIN}}body{margin:0}${cvCss(cv)}</style></head><body>${renderCv(cv)}</body></html>`;

/**
 * CV texts in the order they are drawn, used to check that an exported file reads correctly.
 * Two-column templates read the main column first unless `linear` (DOCX is always one column).
 */
export function cvReadingOrder(cv: Cv, linear = false): string[] {
  const t = getTemplate(cv.template);
  const out = [cv.header.name, cv.header.headline, cv.header.contact];
  const sections =
    t.columns && !linear
      ? [
          ...cv.sections.filter((s) => !SIDE_SECTIONS.includes(s.key)),
          ...cv.sections.filter((s) => SIDE_SECTIONS.includes(s.key)),
        ]
      : cv.sections;
  for (const s of sections) {
    out.push(s.title, s.kind === 'text' ? s.text : '');
    if (s.kind === 'lines') s.lines.forEach((l) => out.push(l.label, l.text));
    if (s.kind === 'entries') {
      for (const e of s.entries) {
        if (t.inlineDates) out.push(e.role, e.org, e.location, e.dates);
        else if (t.roleFirst) out.push(e.role, e.dates, e.org, e.location);
        else out.push(e.org, e.location, e.role, e.dates);
        e.bullets.forEach((b) => out.push(b.text));
      }
    }
  }
  return out.filter((x) => x.trim());
}

export function cvMarkdown(cv: Cv): string {
  const out = [`# ${cv.header.name}`, cv.header.headline, cv.header.contact];
  for (const s of cv.sections) {
    out.push(`## ${s.title}`);
    if (s.kind === 'text') out.push(s.text);
    if (s.kind === 'lines')
      out.push(s.lines.map((l) => `- ${[l.label, l.text].filter(Boolean).join(': ')}`).join('\n'));
    if (s.kind === 'entries') {
      for (const e of s.entries) {
        out.push(
          `### ${[e.role, e.org].filter(Boolean).join(', ')}`,
          [e.location, e.dates].filter(Boolean).join(' | '),
          e.bullets.map((b) => `- ${b.text}`).join('\n'),
        );
      }
    }
  }
  return out.filter(Boolean).join('\n\n') + '\n';
}

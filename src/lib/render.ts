import type { Cv, CvSection } from './schema.ts';
import { getTemplate, SIDE } from './templates.ts';

const esc = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Único generador de HTML: lo usan el editor y el PDF, para que se vean igual. */
export function renderCv(cv: Cv, edit = false): string {
  const t = getTemplate(cv.template);
  const f = (path: string, text: string, cls = '', tag = 'span') =>
    !edit && !text.trim()
      ? ''
      : `<${tag}${cls ? ` class="${cls}"` : ''}${edit ? ` contenteditable="plaintext-only" spellcheck="true" data-path="${esc(path)}"` : ''}>${esc(text)}</${tag}>`;
  const join = (parts: string[], sep: string) =>
    parts.filter(Boolean).join(`<span class="sep">${sep}</span>`);
  const section = (s: CvSection) => {
    const p = `s.${s.id}`;
    const body =
      s.kind === 'text'
        ? f(`${p}.text`, s.text, '', 'p')
        : s.kind === 'lines'
          ? s.lines
              .map(
                (l) =>
                  `<p class="line">${join([f(`${p}.l.${l.id}.label`, l.label, 'b'), f(`${p}.l.${l.id}.text`, l.text)], ': ')}</p>`,
              )
              .join('')
          : s.entries
              .map((e) => {
                const q = `${p}.e.${e.id}`;
                const org = f(`${q}.org`, e.org, t.roleFirst ? '' : 'b'),
                  role = f(`${q}.role`, e.role, t.roleFirst ? 'b' : 'i');
                const loc = f(`${q}.location`, e.location),
                  dates = f(`${q}.dates`, e.dates);
                const [a, b] = t.roleFirst ? [role, org] : [org, role];
                const [ra, rb] = t.roleFirst ? [dates, loc] : [loc, dates];
                const row = (l: string, r: string) =>
                  l || r ? `<div class="row"><div>${l}</div><div class="right">${r}</div></div>` : '';
                const head = t.inlineDates
                  ? `<p>${join([role, org, loc], ', ')}</p><p>${dates}</p>`
                  : row(a, ra) + row(b, rb);
                const list = e.bullets.map((x) => f(`${q}.b.${x.id}`, x.text, '', 'li')).join('');
                return `<div class="entry"><div class="head">${head}</div>${list ? `<ul>${list}</ul>` : ''}</div>`;
              })
              .join('');
    return `<section>${f(`${p}.title`, s.title, '', 'h2')}${body}</section>`;
  };
  const header = `<header>${f('header.name', cv.header.name, '', 'h1')}${f('header.headline', cv.header.headline, 'headline', 'p')}${f('header.contact', cv.header.contact, 'contact', 'p')}</header>`;
  const main = cv.sections
    .filter((s) => !t.columns || !SIDE.includes(s.key))
    .map(section)
    .join('');
  const side = t.columns
    ? cv.sections
        .filter((s) => SIDE.includes(s.key))
        .map(section)
        .join('')
    : '';
  return `<article class="cv" lang="${cv.language}">${header}${t.columns ? `<div class="cols"><div>${main}</div><div class="side">${side}</div></div>` : main}</article>`;
}

export function cvCss(cv: Cv, scope = ''): string {
  const t = getTemplate(cv.template),
    z = (n: number) => `${(n * cv.scale).toFixed(2)}pt`;
  return `.cv{font:${z(t.size)}/1.32 "${t.font}",${t.font === 'Arial' ? 'Helvetica,sans-serif' : 'serif'};color:#111;overflow-wrap:anywhere}
.cv *{box-sizing:border-box}.cv p,.cv ul,.cv h1,.cv h2{margin:0;padding:0}
.cv header{text-align:${t.align};margin-bottom:${z(8)}}
.cv h1{font-size:${z(t.size * 1.9)};line-height:1.2;color:${t.accent};font-weight:700}
.cv .headline{font-size:${z(t.size * 1.1)}}.cv .contact{font-size:${z(t.size * 0.95)}}
.cv section{margin-top:${z(9)}}
.cv h2{font-size:${z(t.size * 1.12)};color:${t.accent};font-weight:700;margin-bottom:${z(3)};break-after:avoid;text-align:${t.titleCenter ? 'center' : 'left'};${t.rule ? `border-bottom:1px solid ${t.accent};` : ''}${t.upper ? 'text-transform:uppercase;' : ''}}
.cv .entry{margin-bottom:${z(6)}}.cv .head{break-inside:avoid;break-after:avoid}
.cv .row{display:flex;justify-content:space-between;gap:12pt}.cv .right{text-align:right;flex:0 0 auto;max-width:45%}
.cv .b{font-weight:700}.cv .i{font-style:italic}
.cv .sep{white-space:pre}.cv ul{padding-left:15pt;list-style:disc}.cv li{margin-top:${z(1.5)};break-inside:avoid}
.cv .text,.cv p{white-space:pre-line}
.cv .cols{display:grid;grid-template-columns:2.2fr 1fr;gap:20pt}.cv .cols section:first-child{margin-top:0}.cv .side{border-left:1px solid #ccc;padding-left:12pt}`.replaceAll(
    '.cv',
    scope ? `${scope} .cv` : '.cv',
  );
}

export const MARGIN = '0.65in';
export const pageHtml = (cv: Cv) =>
  `<!doctype html><html lang="${cv.language}"><head><meta charset="utf-8"><title>${esc(cv.header.name)} - CV</title><style>@page{size:${cv.paper};margin:${MARGIN}}body{margin:0}${cvCss(cv)}</style></head><body>${renderCv(cv)}</body></html>`;

/** Textos en el orden en que se dibujan, para comprobar la lectura del archivo. */
export function cvTexts(cv: Cv, linear = false): string[] {
  const t = getTemplate(cv.template),
    out = [cv.header.name, cv.header.headline, cv.header.contact];
  const sections =
    t.columns && !linear
      ? [
          ...cv.sections.filter((s) => !SIDE.includes(s.key)),
          ...cv.sections.filter((s) => SIDE.includes(s.key)),
        ]
      : cv.sections;
  for (const s of sections) {
    out.push(s.title, s.kind === 'text' ? s.text : '');
    if (s.kind === 'lines') s.lines.forEach((l) => out.push(l.label, l.text));
    if (s.kind === 'entries')
      for (const e of s.entries) {
        out.push(
          ...(t.inlineDates
            ? [e.role, e.org, e.location, e.dates]
            : t.roleFirst
              ? [e.role, e.dates, e.org, e.location]
              : [e.org, e.location, e.role, e.dates]),
        );
        e.bullets.forEach((b) => out.push(b.text));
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
    if (s.kind === 'entries')
      for (const e of s.entries)
        out.push(
          `### ${[e.role, e.org].filter(Boolean).join(', ')}`,
          [e.location, e.dates].filter(Boolean).join(' | '),
          e.bullets.map((b) => `- ${b.text}`).join('\n'),
        );
  }
  return out.filter(Boolean).join('\n\n') + '\n';
}

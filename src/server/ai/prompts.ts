/**
 * Prompt templates live in /prompts as Markdown (see prompts/README.md).
 *
 *   {{name}}            replaced by a value; an unknown placeholder throws, so typos are caught
 *   {{> shared/rules}}  includes another template
 *
 * A copy in <data folder>/prompts/ takes precedence over the bundled file, so prompts can be tuned
 * in the installed app without rebuilding. Files are read on every call: edits apply immediately.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir } from '../storage/store.ts';

const NAME = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;

/** Bundled prompts: CVMAKER_PROMPTS, or ./prompts next to the app (the desktop build copies it there). */
export const bundledPromptsDir = () =>
  path.resolve(
    /* turbopackIgnore: true */ process.env.CVMAKER_PROMPTS ?? path.join(process.cwd(), 'prompts'),
  );

function readTemplate(name: string): string {
  if (!NAME.test(name)) throw new Error(`Invalid prompt name: ${name}`);
  for (const dir of [path.join(dataDir(), 'prompts'), bundledPromptsDir()]) {
    try {
      return readFileSync(path.join(dir, `${name}.md`), 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }
  throw new Error(`Prompt not found: prompts/${name}.md`);
}

/** The template with its includes resolved, before placeholders are filled. */
export function loadTemplate(name: string, depth = 0): string {
  if (depth > 5) throw new Error(`Prompt includes are nested too deeply: ${name}`);
  return readTemplate(name)
    .replace(/\{\{>\s*([a-z0-9/-]+)\s*\}\}/g, (_, include: string) =>
      loadTemplate(include, depth + 1).trimEnd(),
    )
    .trimEnd();
}

/** Placeholders used by a template (includes resolved). */
export const placeholdersOf = (name: string) => [
  ...new Set([...loadTemplate(name).matchAll(/\{\{\s*([a-zA-Z]+)\s*\}\}/g)].map((m) => m[1])),
];

/** Renders a prompt. Every placeholder must have a value; values are inserted as they are. */
export function renderPrompt(name: string, values: Record<string, string>): string {
  return loadTemplate(name).replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw new Error(`Prompt ${name} uses {{${key}}} but no value was given`);
    return values[key];
  });
}

/**
 * Wraps untrusted content (profile, postings, emails, transcripts) in a data tag.
 * A closing tag inside the content is broken up, so the content cannot end the block early.
 */
export function dataBlock(name: string, value: unknown): string {
  const content = typeof value === 'string' ? value : JSON.stringify(value, null, 1);
  return `<data name="${name}">\n${content.replaceAll('</data', '< /data')}\n</data>`;
}

/** Text the person typed that becomes an instruction: it must not open or close data tags. */
export const personInstruction = (text: string) => text.replaceAll('<', '‹');

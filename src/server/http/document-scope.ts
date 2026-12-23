/**
 * A CV or letter that can be edited, previewed, exported and improved with AI. Three kinds share the
 * same endpoints:
 *   person   the general CV            /people/:id/...
 *   job      the CV tailored to a job  /people/:id/jobs/:job/...
 *   library  a document of the library /people/:id/docs/:doc/...
 */
import path from 'node:path';
import { isLanguage, translator } from '../../core/i18n.ts';
import { buildCv } from '../../core/profile.ts';
import { Cv, type Letter } from '../../core/schema.ts';
import { titleSlug } from '../documents/export.ts';
import { commit, saveDoc, type LibraryDoc } from '../services/library.ts';
import { getMarket } from '../services/markets.ts';
import type { JobRecord } from '../storage/jobs.ts';
import { personFile, type PersonData } from '../storage/people.ts';
import { backupFile, personPath, slug, timestamp, writeData } from '../storage/store.ts';
import type { TaskScope } from '../ai/tasks.ts';

export interface DocumentScope {
  kind: 'cv' | 'letter';
  /** Folder for exports/, tasks/ and results/. */
  base: string;
  person: string;
  data: PersonData;
  job: JobRecord | null;
  current: Cv | Letter | null;
  save(content: unknown): Promise<void>;
  /** File name for an export, without extension. */
  exportName(doc: Cv | Letter): string;
  afterExport(file: string): Promise<void>;
}

/** "Ana-Nunez-Acme-ES-20261222-101500-000": person, context, language, timestamp. */
const cvFileName = (cv: Cv, context: string) =>
  [titleSlug(slug(cv.header.name)) || 'CV', titleSlug(slug(context)), cv.language.toUpperCase(), timestamp()]
    .filter(Boolean)
    .join('-');

/** The CV template and paper size that suit the person's main market. */
export function defaultCvLayout(data: PersonData) {
  const market = getMarket(data.config.market);
  return { template: data.cv?.template ?? market.cvTemplate, paper: data.cv?.paper ?? market.paper };
}

export function personScope(person: string, data: PersonData): DocumentScope {
  const file = personFile(person, 'cv');
  return {
    kind: 'cv',
    base: personPath(person),
    person,
    data,
    job: null,
    current: data.cv,
    async save(content) {
      await writeData(file, Cv.parse(content));
    },
    exportName: (cv) => cvFileName(cv as Cv, (cv as Cv).header.headline),
    afterExport: async () => {},
  };
}

export function jobScope(person: string, data: PersonData, job: JobRecord): DocumentScope {
  const file = path.join(job.base, 'cv.json');
  return {
    kind: 'cv',
    base: job.base,
    person,
    data,
    job,
    current: job.cv,
    async save(content) {
      await writeData(file, Cv.parse(content));
    },
    exportName: (cv) => cvFileName(cv as Cv, job.meta.company),
    afterExport: async () => {},
  };
}

export function libraryScope(person: string, data: PersonData, doc: LibraryDoc): DocumentScope {
  const t = translator(data.config.uiLanguage);
  return {
    kind: doc.meta.kind,
    base: doc.base,
    person,
    data,
    job: null,
    current: doc.doc,
    save: (content) => saveDoc(person, doc.id, content),
    exportName: (d) =>
      'kind' in d
        ? [slug(d.header.name) || 'letter', slug(doc.meta.name), timestamp()].join('-')
        : cvFileName(d, doc.meta.name),
    afterExport: async (file) => {
      await commit(person, doc.id, t('documentScope.exported', { file }));
    },
  };
}

/** The same scope, seen by the AI task runner. */
export const taskScopeOf = (scope: DocumentScope): TaskScope => ({
  person: scope.person,
  data: scope.data,
  job: scope.job,
  cv: scope.kind === 'cv' ? (scope.current as Cv | null) : null,
  base: scope.base,
});

/** Creates (or recreates) the CV of a person or job scope and keeps a backup of the previous one. */
export async function createScopeCv(
  scope: DocumentScope,
  body: Record<string, unknown>,
  fromLibrary: Cv | null,
): Promise<Cv> {
  const { data } = scope;
  const language = isLanguage(body.language) ? body.language : (data.cv?.language ?? data.config.cvLanguage);
  // A job CV starts from the chosen library CV or the general CV; if the language changes, from the profile.
  const source = fromLibrary ?? data.cv;
  const cv =
    scope.job && source && source.language === language
      ? { ...structuredClone(source), changes: [] }
      : buildCv(data.profile, { language, ...defaultCvLayout(data) });
  const file = scope.job ? path.join(scope.base, 'cv.json') : personFile(scope.person, 'cv');
  await backupFile(file);
  await writeData(file, cv);
  return cv;
}

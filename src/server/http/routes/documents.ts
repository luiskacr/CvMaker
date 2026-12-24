/**
 * Endpoints shared by every document scope (general CV, job CV, library document):
 *   PUT  cv                 save the document
 *   POST preview            PDF preview of an unsaved document
 *   POST export             export to pdf | docx | md and check the result
 *   GET  file/:name         download a previous export
 *   POST ats                "ATS-style" reading of the PDF (CVs only)
 *   POST extract            text of an uploaded file, not stored (transcripts, emails)
 *   POST task|run|result/:task   AI tasks (see server/ai/tasks.ts)
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isTask } from '../../../core/ai-tasks.ts';
import { atsCompare, atsRead } from '../../../core/ats.ts';
import { Cv, Letter } from '../../../core/schema.ts';
import { UserError } from '../../errors.ts';
import { assertFormat, downloadName, EXPORT_TYPES, exportCv, exportLetter } from '../../documents/export.ts';
import { cvToPdf, letterToPdf, pdfText } from '../../documents/pdf.ts';
import { readUpload } from '../../documents/upload.ts';
import { writeData } from '../../storage/store.ts';
import { loadTaskResult, prepareTask, runTask } from '../../ai/tasks.ts';
import { taskResultReady } from '../../services/agent-tasks.ts';
import { taskScopeOf, type DocumentScope } from '../document-scope.ts';
import { aiHeaders, binary, download, json, notFound, ok, readJson, readJsonStrict } from '../respond.ts';
import type { RouteContext, Router } from '../router.ts';

const SAFE_FILE = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
const MAX_EXTRACT_BYTES = 20e6;

export type ScopeResolver = (ctx: RouteContext) => Promise<DocumentScope>;

const parseDoc = (scope: DocumentScope, raw: unknown): Cv | Letter =>
  scope.kind === 'letter' ? Letter.parse(raw) : Cv.parse(raw);
const isLetter = (doc: Cv | Letter): doc is Letter => 'kind' in doc && doc.kind === 'letter';

export function registerDocumentRoutes(
  router: Router,
  prefix: string,
  resolve: ScopeResolver,
  options: { tasks: boolean },
) {
  const route = (p: string) => `${prefix}/${p}`;

  router.put(route('cv'), async (ctx) => {
    const scope = await resolve(ctx);
    await scope.save(await readJsonStrict(ctx.req));
    return ok();
  });

  router.post(route('preview'), async (ctx) => {
    const scope = await resolve(ctx);
    const { cv: raw } = await readJson(ctx.req);
    const doc = parseDoc(scope, raw);
    return binary(isLetter(doc) ? await letterToPdf(doc) : await cvToPdf(doc), EXPORT_TYPES.pdf);
  });

  router.post(route('export'), async (ctx) => {
    const scope = await resolve(ctx);
    const { cv: raw, format } = await readJson(ctx.req);
    assertFormat(format);
    const doc = parseDoc(scope, raw);
    const { data, checks } = isLetter(doc) ? await exportLetter(doc, format) : await exportCv(doc, format);
    const file = `${scope.exportName(doc)}.${format}`;
    await writeData(path.join(scope.base, 'exports', file), data);
    await scope.afterExport(file);
    return json({ file, checks });
  });

  router.get(route('file/:name'), async (ctx) => {
    const scope = await resolve(ctx);
    const name = ctx.params.name;
    if (!SAFE_FILE.test(name)) return notFound();
    const ext = name.split('.').pop() ?? '';
    const type = EXPORT_TYPES[ext as keyof typeof EXPORT_TYPES] ?? 'application/octet-stream';
    return download(
      new Uint8Array(await readFile(path.join(scope.base, 'exports', name))),
      type,
      downloadName(name),
    );
  });

  router.post(route('ats'), async (ctx) => {
    const scope = await resolve(ctx);
    if (scope.kind !== 'cv') return notFound();
    const cv = Cv.parse((await readJson(ctx.req)).cv);
    const { text } = await pdfText(await cvToPdf(cv));
    const read = atsRead(text);
    return json({ text, read, checks: atsCompare(cv, read, text) });
  });

  router.post(route('extract'), async (ctx) => {
    await resolve(ctx);
    const file = (await ctx.req.formData()).get('file');
    if (!(file instanceof File) || file.size > MAX_EXTRACT_BYTES) {
      throw new UserError('errors.invalidFile20');
    }
    return json({ text: await readUpload(file.name, new Uint8Array(await file.arrayBuffer())) });
  });

  if (!options.tasks) return;
  const taskRoute = (mode: 'task' | 'run' | 'result') =>
    router.post(route(`${mode}/:task`), async (ctx) => {
      const scope = await resolve(ctx);
      const task = ctx.params.task;
      if (scope.kind !== 'cv' || !isTask(task, !!scope.job)) return notFound();
      const body = await readJson(ctx.req);
      const taskScope = taskScopeOf(scope);
      if (mode === 'task') return json(await prepareTask(task, body, taskScope));
      if (mode === 'run') {
        const r = await runTask(task, body, taskScope, ctx.req.signal);
        return json(r.result, 200, aiHeaders(r));
      }
      return json(await loadTaskResult(task, body, taskScope));
    });
  taskRoute('task');
  taskRoute('run');
  taskRoute('result');
  // The app waits for a connected chat app or agent to finish a task.
  router.get(route('status/:task'), async (ctx) => {
    const scope = await resolve(ctx);
    const task = ctx.params.task;
    if (scope.kind !== 'cv' || !isTask(task, !!scope.job)) return notFound();
    return json({ ready: await taskResultReady(taskScopeOf(scope).base, task) });
  });
}

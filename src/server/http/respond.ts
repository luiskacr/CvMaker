/** Response helpers and the mapping from errors to HTTP status codes. */
import { DEFAULT_LANG, isLanguage, translator, type Lang } from '../../core/i18n.ts';
import { AuthError, NotFoundError, UserError } from '../errors.ts';

export const json = (value: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(value, { status, headers });

/** Which AI answered, and which ones were skipped and why (the UI tells the person). */
export const aiHeaders = (r: { used: string; skipped: { id: string; error: string }[] }) => ({
  'x-cvmaker-ai': r.used,
  ...(r.skipped.length ? { 'x-cvmaker-ai-skipped': encodeURIComponent(JSON.stringify(r.skipped)) } : {}),
});
export const ok = () => json({ ok: true });
export const notFound = () => json({ error: 'Not found' }, 404);

/**
 * The language to answer in: the app sends `x-cvmaker-lang`; other clients (agents) can use
 * Accept-Language. English otherwise.
 */
export function requestLanguage(req: Request): Lang {
  const candidates = [
    req.headers.get('x-cvmaker-lang'),
    ...(req.headers.get('accept-language') ?? '').split(',').map((x) => x.split(/[;-]/)[0].trim()),
  ];
  return candidates.find(isLanguage) ?? DEFAULT_LANG;
}

/** A file download. The name is encoded so accents survive. */
export const download = (data: Uint8Array | string, type: string, name: string) =>
  new Response(typeof data === 'string' ? data : Buffer.from(data), {
    headers: {
      'content-type': type,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });

/** Inline binary content (PDF previews). */
export const binary = (data: Uint8Array, type: string) =>
  new Response(Buffer.from(data), { headers: { 'content-type': type } });

/** Reads a JSON body; an empty or invalid body is an empty object. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => ({}));
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

/** Reads a JSON body that must be valid (it is validated by a schema next). */
export const readJsonStrict = (req: Request): Promise<unknown> => req.json();

export function errorResponse(e: unknown, lang: Lang = DEFAULT_LANG): Response {
  const t = translator(lang);
  if (e instanceof UserError) {
    const status = e instanceof AuthError ? 401 : e instanceof NotFoundError ? 404 : 400;
    return json({ error: t(e.key, e.params), code: e.key }, status);
  }
  if ((e as Error).name === 'ZodError' || e instanceof SyntaxError) {
    return json({ error: t('errors.invalidData'), code: 'errors.invalidData' }, 400);
  }
  if ((e as NodeJS.ErrnoException).code === 'ENOENT') return notFound();
  console.error(e);
  return json({ error: t('errors.unexpected'), code: 'errors.unexpected' }, 500);
}

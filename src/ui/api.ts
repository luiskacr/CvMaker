/** Client for the local API. Errors come back as bilingual messages ready to show. */
import type { Translate } from '../core/i18n.ts';

/** Text in the active language: `t('Spanish', 'English')`. */
export type T = Translate;

let language = '';
/** The interface language, sent with every request so server messages come back in it. */
export const setApiLanguage = (lang: string) => {
  language = lang;
};

/** Headers for direct fetch calls (streaming or cancellable requests): JSON plus the interface language. */
export const jsonHeaders = (): Record<string, string> => ({
  'content-type': 'application/json',
  ...(language ? { 'x-cvmaker-lang': language } : {}),
});

/** Calls `/api<path>`. JSON bodies are serialized; FormData is sent as is. JSON or a Blob comes back. */
export async function apiRoot<R = unknown>(path: string, method = 'GET', body?: unknown): Promise<R> {
  const isForm = body instanceof FormData;
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(language ? { 'x-cvmaker-lang': language } : {}),
        ...(isForm || body === undefined ? {} : { 'content-type': 'application/json' }),
      },
    });
  } catch {
    throw new Error(
      'La app no responde. Abra CvMaker de nuevo. / The app is not responding. Open CvMaker again.',
    );
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Error ${r.status}`);
  return (r.headers.get('content-type')?.includes('json') ? r.json() : r.blob()) as Promise<R>;
}

/** Calls `/api/people<path>`: most of the app works on one person. */
export const api = <R = unknown>(path: string, method = 'GET', body?: unknown) =>
  apiRoot<R>(`/people${path}`, method, body);

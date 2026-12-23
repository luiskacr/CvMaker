export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let r: Response;
  try {
    r = await fetch(`/api/people${path}`, {
      method,
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: form || body === undefined ? {} : { 'content-type': 'application/json' },
    });
  } catch {
    throw new Error(
      'La app no responde. Abra CvMaker de nuevo. / The app is not responding. Open CvMaker again.',
    );
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Error ${r.status}`);
  return (r.headers.get('content-type')?.includes('json') ? r.json() : r.blob()) as Promise<T>;
}
export type T = (es: string, en: string) => string;

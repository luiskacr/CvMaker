/**
 * The API only answers this computer and this app.
 *
 * 1. Websites: the host must be localhost and a cross-site browser request is refused (CSRF, DNS rebinding).
 * 2. Other programs and other accounts on this computer: when the app starts the server it sets a session
 *    key (CVMAKER_SESSION_KEY) and gives it only to its own window, as an HttpOnly cookie. Without it, the
 *    personal data cannot be read, even from localhost. Agents use their own token (/api/agent/*), and
 *    /api/session turns a key from the app into the cookie (to open the app in a browser).
 *    Development (`npm run dev`) runs without a key.
 */
import { timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'cvmaker_session';

export function isAllowedRequest(req: Request): boolean {
  const host = req.headers.get('host') ?? '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  const origin = req.headers.get('origin');
  if (origin && origin !== `http://${host}`) return false;
  const site = req.headers.get('sec-fetch-site');
  // Opening a download link directly (site "none") is fine for GET only.
  return !site || site === 'same-origin' || (site === 'none' && req.method === 'GET');
}

/** Compares two secrets in constant time. */
export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const cookie = (req: Request, name: string) =>
  (req.headers.get('cookie') ?? '')
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === name)?.[1] ?? '';

/** True when the request carries the app's session key, or none is required for this path. */
export function hasSession(req: Request, path: string[]): boolean {
  const key = process.env.CVMAKER_SESSION_KEY;
  if (!key) return true;
  if (path[0] === 'agent' || path[0] === 'session') return true;
  return sameSecret(cookie(req, SESSION_COOKIE), key);
}

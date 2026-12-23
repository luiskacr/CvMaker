/**
 * The API only answers this computer and this app. It blocks other websites (CSRF) and DNS rebinding:
 * the host must be localhost, and a cross-site browser request is refused.
 */
export function isAllowedRequest(req: Request): boolean {
  const host = req.headers.get('host') ?? '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  const origin = req.headers.get('origin');
  if (origin && origin !== `http://${host}`) return false;
  const site = req.headers.get('sec-fetch-site');
  // Opening a download link directly (site "none") is fine for GET only.
  return !site || site === 'same-origin' || (site === 'none' && req.method === 'GET');
}

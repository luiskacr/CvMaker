/**
 * Is there a newer CvMaker? Asks GitHub for the latest release of the repository (no account, no data
 * about the person: only the request itself). Cached for six hours.
 */
import pkg from '../../../package.json' with { type: 'json' };
import { UPDATE_REPO, updateInfo, type Release, type UpdateInfo } from '../../core/updates.ts';
import { UserError } from '../errors.ts';

const CACHE_MS = 6 * 3600_000;
let cache: { at: number; info: UpdateInfo } | null = null;

/** The running version: the desktop app passes its own; otherwise the project's. */
export const currentVersion = () => process.env.CVMAKER_VERSION ?? pkg.version;

export async function checkForUpdate(force = false): Promise<UpdateInfo> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.info;
  const repo = process.env.CVMAKER_UPDATE_REPO ?? UPDATE_REPO;
  let res: Response;
  try {
    res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'CvMaker-updater' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new UserError('errors.updateUnreachable');
  }
  if (res.status === 404) {
    const info = {
      current: currentVersion(),
      latest: currentVersion(),
      available: false,
      highlights: [],
      url: `https://github.com/${repo}/releases`,
      publishedAt: '',
    };
    cache = { at: Date.now(), info };
    return info;
  }
  if (!res.ok) throw new UserError('errors.updateUnreachable');
  const info = updateInfo(currentVersion(), (await res.json()) as Release);
  cache = { at: Date.now(), info };
  return info;
}

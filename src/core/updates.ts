/**
 * Updates from the GitHub releases of the repository: is there a newer version, what changed, and which
 * file fits this computer. Pure, shared by the server (checking) and tested; the desktop app downloads,
 * verifies and installs (desktop/updater.mjs).
 */

/** Where releases are published. Forks set CVMAKER_UPDATE_REPO. */
export const UPDATE_REPO = 'luiskacr/CvMaker';

/** -1, 0 or 1, comparing "1.2.3" style versions (a leading "v" and pre-release suffixes are ignored). */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .replace(/^v/, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) ? 1 : -1;
  }
  return 0;
}

export type Release = {
  tag_name: string;
  name?: string;
  body?: string;
  html_url: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets: { name: string; browser_download_url: string; size: number }[];
};

export type UpdateInfo = {
  current: string;
  latest: string;
  available: boolean;
  /** What changed, one line per change, from the release notes. */
  highlights: string[];
  url: string;
  publishedAt: string;
};

/**
 * The changes listed in a release's notes ("What's Changed", generated from merged pull requests), as plain
 * lines: "Several AIs with fallback" instead of "* Several AIs with fallback by @user in https://…/pull/7".
 */
export function releaseHighlights(body = ''): string[] {
  const start = body.search(/^#+\s*What'?s Changed/im);
  if (start < 0) return [];
  const section = body.slice(start).split('\n').slice(1);
  const out: string[] = [];
  for (const line of section) {
    if (/^#+\s/.test(line) || /^\*\*Full Changelog/i.test(line)) break;
    const m = /^\s*[*-]\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = m[1]
      .replace(/\s+by\s+@[\w-]+(\[bot\])?\s+in\s+\S+\s*$/i, '')
      .replace(/\s+in\s+https?:\/\/\S+\s*$/i, '')
      .replace(/[*_`]/g, '')
      .trim();
    if (text && !/^(Release|Sync main into dev|Hotfix:)/i.test(text)) out.push(text);
  }
  return out;
}

export function updateInfo(current: string, release: Release): UpdateInfo {
  const latest = release.tag_name.replace(/^v/, '');
  return {
    current,
    latest,
    available: !release.draft && !release.prerelease && compareVersions(latest, current) > 0,
    highlights: releaseHighlights(release.body),
    url: release.html_url,
    publishedAt: release.published_at ?? '',
  };
}

/** The installer for this computer, named as the release workflow publishes it; null if there is none. */
export function updateAssetName(version: string, platform: string, arch: string, installed: boolean) {
  if (platform === 'darwin') return `CvMaker-${version}-mac-${arch === 'arm64' ? 'arm64' : 'x64'}.zip`;
  if (platform === 'win32' && installed) return `CvMaker-${version}-windows-setup.exe`;
  return null; // Portable Windows copies and Linux: the person downloads it from the release page.
}

/** "sha256  file" lines of SHA256SUMS.txt. */
export function parseChecksums(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (m) out.set(m[2].trim(), m[1].toLowerCase());
  }
  return out;
}

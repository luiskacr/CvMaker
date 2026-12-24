// Downloads, verifies and installs a new version from the repository's GitHub releases.
//
// Trust: the release's SHA256SUMS.txt must carry a valid ed25519 signature (SHA256SUMS.txt.sig) made with
// the private key that only the release workflow has (GitHub secret CVMAKER_UPDATE_KEY); the public key
// ships in the app (update-key.pem). The installer's SHA-256 must then match that list. Downloads only come
// from this repository's release URLs. The page cannot pass paths or URLs: it only asks to download and
// install what this module found.
//
// Installing: on macOS the new CvMaker.app replaces the current one after the app quits, then reopens; on
// Windows the installer runs silently and reopens the app. Portable copies and Linux open the release page.
import { spawn } from 'node:child_process';
import { createHash, verify } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { access, constants } from 'node:fs/promises';
import path from 'node:path';

export const REPO = process.env.CVMAKER_UPDATE_REPO ?? 'luiskacr/CvMaker';
const UA = { 'user-agent': 'CvMaker-updater' };

/** Same rules as src/core/updates.ts (tested together). */
export function assetName(version, platform, arch, installed) {
  if (platform === 'darwin') return `CvMaker-${version}-mac-${arch === 'arm64' ? 'arm64' : 'x64'}.zip`;
  if (platform === 'win32' && installed) return `CvMaker-${version}-windows-setup.exe`;
  return null;
}

export function parseChecksums(text) {
  const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (m) out.set(m[2].trim(), m[1].toLowerCase());
  }
  return out;
}

/** True when the checksum list was signed with the release key. */
export function verifyChecksums(text, signatureBase64, publicKeyPem) {
  try {
    return verify(null, Buffer.from(text), publicKeyPem, Buffer.from(signatureBase64.trim(), 'base64'));
  } catch {
    return false;
  }
}

/** Only files of this repository's releases are downloaded. */
export const fromThisRepo = (url) =>
  typeof url === 'string' && url.startsWith(`https://github.com/${REPO}/releases/download/`);

/** Installed with the Windows installer (not a portable copy): its uninstaller sits next to the app. */
export const installedOnWindows = (execPath) =>
  existsSync(path.join(path.dirname(execPath), 'Uninstall CvMaker.exe'));

async function getText(url) {
  if (!fromThisRepo(url)) throw new Error('untrusted-url');
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`download-${res.status}`);
  return res.text();
}

/** Streams a file to disk, hashing it on the way, with progress. */
async function download(url, file, total, onProgress) {
  if (!fromThisRepo(url)) throw new Error('untrusted-url');
  const res = await fetch(url, { headers: UA });
  if (!res.ok || !res.body) throw new Error(`download-${res.status}`);
  const hash = createHash('sha256');
  const out = createWriteStream(file, { mode: 0o600 });
  let received = 0;
  for await (const chunk of res.body) {
    hash.update(chunk);
    received += chunk.length;
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    onProgress?.({ received, total });
  }
  await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
  return hash.digest('hex');
}

/**
 * Finds the latest release, checks it is newer and signed, downloads the installer for this computer and
 * verifies it. Returns what install() needs, or { manual: url } when this copy must be updated by hand.
 */
export async function downloadUpdate({
  current,
  platform,
  arch,
  execPath,
  dir,
  publicKeyPem,
  onProgress,
  newer,
}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { ...UA, accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error('no-release');
  const release = await res.json();
  const version = String(release.tag_name ?? '').replace(/^v/, '');
  if (!newer(version, current)) throw new Error('up-to-date');
  const name = assetName(version, platform, arch, platform === 'win32' && installedOnWindows(execPath));
  if (!name) return { manual: release.html_url, version };
  const find = (n) => release.assets?.find((a) => a.name === n);
  const asset = find(name);
  const sums = find('SHA256SUMS.txt');
  const sig = find('SHA256SUMS.txt.sig');
  if (!asset || !sums || !sig) throw new Error('unsigned-release');
  const list = await getText(sums.browser_download_url);
  if (!verifyChecksums(list, await getText(sig.browser_download_url), publicKeyPem))
    throw new Error('bad-signature');
  const expected = parseChecksums(list).get(name);
  if (!expected) throw new Error('not-in-checksums');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, name);
  const actual = await download(asset.browser_download_url, file, asset.size, onProgress);
  if (actual !== expected) {
    rmSync(file, { force: true });
    throw new Error('bad-checksum');
  }
  return { file, version, kind: platform === 'darwin' ? 'mac' : 'windows' };
}

const run = (cmd, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)}-${code}`))));
  });

/** The running CvMaker.app (macOS). */
export const currentMacApp = (execPath) => path.resolve(path.dirname(execPath), '..', '..');

/**
 * Prepares the installation and returns a function that starts it; the caller then quits the app.
 * macOS: unzips next to the download, then a small script waits for CvMaker to quit, swaps the apps
 * (restoring the old one if anything fails) and reopens it. Windows: the installer, silent, reopens the app.
 */
export async function prepareInstall(update, execPath, { pid = process.pid, reopen = true } = {}) {
  if (update.kind === 'windows') {
    return () => spawn(update.file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
  }
  const app = currentMacApp(execPath);
  if (!app.endsWith('.app')) throw new Error('not-an-app');
  await access(path.dirname(app), constants.W_OK).catch(() => {
    throw new Error('not-writable');
  });
  const unpacked = path.join(path.dirname(update.file), 'unpacked');
  rmSync(unpacked, { recursive: true, force: true });
  await run('/usr/bin/ditto', ['-x', '-k', update.file, unpacked]);
  const fresh = path.join(unpacked, 'CvMaker.app');
  if (!existsSync(path.join(fresh, 'Contents', 'Info.plist'))) throw new Error('bad-package');
  if (!readFileSync(path.join(fresh, 'Contents', 'Info.plist'), 'utf8').includes('cr.cvmaker.desktop'))
    throw new Error('bad-package');
  // Paths go through the environment, never into the script text.
  const script = [
    'while kill -0 "$CVM_PID" 2>/dev/null; do sleep 0.5; done',
    'rm -rf "$CVM_OLD"',
    'if mv "$CVM_APP" "$CVM_OLD" && mv "$CVM_NEW" "$CVM_APP"; then rm -rf "$CVM_OLD"; else [ -d "$CVM_OLD" ] && [ ! -d "$CVM_APP" ] && mv "$CVM_OLD" "$CVM_APP"; fi',
    ...(reopen ? ['open "$CVM_APP"'] : []),
  ].join('\n');
  const env = {
    ...process.env,
    CVM_PID: String(pid),
    CVM_APP: app,
    CVM_NEW: fresh,
    CVM_OLD: `${app}.old`,
  };
  return () => spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore', env }).unref();
}

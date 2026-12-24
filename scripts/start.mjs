// Starts the web version: installs dependencies and builds when needed, then opens the browser.
// Used by start-mac.command and start-windows.bat.
import { execSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const url = 'http://localhost:4310';
process.chdir(root);

const [major] = process.versions.node.split('.').map(Number);
if (major < 24) {
  console.error(`CvMaker needs Node 24 (you have ${process.version}). Download it from https://nodejs.org`);
  process.exit(1);
}

/**
 * The session key: the server only shows personal data to the browser that opened it through this launcher
 * (see src/server/http/security.ts). Kept in the data folder, readable only by this account, so bookmarks
 * keep working in the same browser.
 */
const dataDir = path.resolve(process.env.CVMAKER_DATA ?? path.join(root, 'data'));
const keyFile = path.join(dataDir, 'session-key');
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64url'), { mode: 0o600 });
const key = readFileSync(keyFile, 'utf8').trim();
// base64url: safe inside the shell command below.
const entry = `${url}/api/session?key=${key}`;

const openBrowser = () =>
  spawn(
    process.platform === 'win32'
      ? `start "" "${entry}"`
      : process.platform === 'darwin'
        ? `open "${entry}"`
        : `xdg-open "${entry}"`,
    { shell: true, stdio: 'ignore' },
  ).on('error', () => {});
const newestChange = (p) =>
  statSync(p).isDirectory()
    ? Math.max(0, ...readdirSync(p).map((f) => newestChange(path.join(p, f))))
    : statSync(p).mtimeMs;
const isOutdated = (file, ...sources) =>
  !existsSync(file) || statSync(file).mtimeMs < Math.max(...sources.map(newestChange));
// Any answer means CvMaker is there (403: it asks for the session key).
const isRunning = () =>
  fetch(`${url}/api/people`).then(
    (r) => r.ok || r.status === 403,
    () => false,
  );

if (await isRunning()) {
  console.log('CvMaker is already open.');
  openBrowser();
  process.exit(0);
}
if (isOutdated('node_modules/.package-lock.json', 'package-lock.json'))
  execSync('npm ci', { stdio: 'inherit' });
if (isOutdated('.next/BUILD_ID', 'src', 'prompts', 'markets', 'next.config.ts', 'package-lock.json')) {
  execSync('npm run build', { stdio: 'inherit' });
}

const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '4310'],
  {
    stdio: 'inherit',
    env: { ...process.env, CVMAKER_DATA: dataDir, CVMAKER_SESSION_KEY: key },
  },
);
server.on('exit', (code) => process.exit(code ?? 0));
for (let i = 0; i < 60; i++) {
  if (await isRunning()) {
    console.log(`\nCvMaker: ${url}\nKeep this window open. Press Ctrl + C to close.`);
    if (!process.env.NO_OPEN) openBrowser();
    break;
  }
  await new Promise((r) => setTimeout(r, 500));
}

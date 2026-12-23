// Starts the web version: installs dependencies and builds when needed, then opens the browser.
// Used by start-mac.command and start-windows.bat.
import { execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const url = 'http://localhost:4310';
process.chdir(root);

const [major] = process.versions.node.split('.').map(Number);
if (major < 24) {
  console.error(`CvMaker needs Node 24 (you have ${process.version}). Download it from https://nodejs.org`);
  process.exit(1);
}

const openBrowser = () =>
  spawn(
    process.platform === 'win32'
      ? `start "" ${url}`
      : process.platform === 'darwin'
        ? `open ${url}`
        : `xdg-open ${url}`,
    { shell: true, stdio: 'ignore' },
  ).on('error', () => {});
const newestChange = (p) =>
  statSync(p).isDirectory()
    ? Math.max(0, ...readdirSync(p).map((f) => newestChange(path.join(p, f))))
    : statSync(p).mtimeMs;
const isOutdated = (file, ...sources) =>
  !existsSync(file) || statSync(file).mtimeMs < Math.max(...sources.map(newestChange));
const isRunning = () =>
  fetch(`${url}/api/people`).then(
    (r) => r.ok,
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

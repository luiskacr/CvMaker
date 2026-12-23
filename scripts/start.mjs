import { execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'),
  url = 'http://localhost:4310';
process.chdir(root);
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`Necesita Node 24 (tiene ${process.version}). Descárguelo en https://nodejs.org`);
  process.exit(1);
}
const open = () =>
  spawn(
    process.platform === 'win32'
      ? `start "" ${url}`
      : process.platform === 'darwin'
        ? `open ${url}`
        : `xdg-open ${url}`,
    { shell: true, stdio: 'ignore' },
  ).on('error', () => {});
const newest = (p) =>
  statSync(p).isDirectory()
    ? Math.max(0, ...readdirSync(p).map((f) => newest(path.join(p, f))))
    : statSync(p).mtimeMs;
const older = (file, ...sources) =>
  !existsSync(file) || statSync(file).mtimeMs < Math.max(...sources.map(newest));

if (
  await fetch(`${url}/api/people`).then(
    (r) => r.ok,
    () => false,
  )
) {
  console.log('CvMaker ya está abierto.');
  open();
  process.exit(0);
}
if (older('node_modules/.package-lock.json', 'package-lock.json')) execSync('npm ci', { stdio: 'inherit' });
if (older('.next/BUILD_ID', 'src', 'next.config.ts', 'package-lock.json'))
  execSync('npm run build', { stdio: 'inherit' });
const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '4310'],
  { stdio: 'inherit' },
);
server.on('exit', (code) => process.exit(code ?? 0));
for (let i = 0; i < 60; i++) {
  if (
    await fetch(`${url}/api/people`).then(
      (r) => r.ok,
      () => false,
    )
  ) {
    console.log(`\nCvMaker: ${url}\nDeje esta ventana abierta. Ctrl + C para cerrar.`);
    if (!process.env.NO_OPEN) open();
    break;
  }
  await new Promise((r) => setTimeout(r, 500));
}

// Builds the CvMaker desktop app.
//   node scripts/desktop.mjs             installer for this computer (dist-desktop/), this CPU only
//   node scripts/desktop.mjs --all-arch  macOS: installers for Apple Silicon and Intel (to share)
//   node scripts/desktop.mjs --install   macOS: build and install into /Applications, no installer
//   node scripts/desktop.mjs --run       build and open the app without packaging
//   node scripts/desktop.mjs --win       Windows installer and portable .zip
//
// Unpacked .app folders are removed after building: macOS registers every .app it finds, and leftover
// copies in dist-desktop/ showed up in Launchpad and Spotlight as extra installations.
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const args = new Set(process.argv.slice(2));
process.chdir(root);

const run = (cmd, env = {}) => execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });
const isMac = process.platform === 'darwin';
const out = '.next-desktop';
const standalone = path.join(out, 'standalone');
const dist = 'dist-desktop';
const LSREGISTER =
  '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

function buildServer() {
  rmSync(out, { recursive: true, force: true });
  run('npx next build', { CVMAKER_DIST: out, CVMAKER_STANDALONE: '1' });
  // Standalone output does not copy static assets: they go next to the server.
  cpSync(path.join(out, 'static'), path.join(standalone, out, 'static'), { recursive: true });
  if (existsSync('public')) cpSync('public', path.join(standalone, 'public'), { recursive: true });
  // Prompts and the market catalog are read at runtime from the server folder.
  for (const dir of ['prompts', 'markets']) cpSync(dir, path.join(standalone, dir), { recursive: true });

  // Next leaves links (symbolic links, or plain folders on Windows) to external packages under
  // .next-desktop/node_modules/<name>-<hash>. Its tracing copies only part of them (playwright-core misses
  // browsers.json), so both the package and the link are replaced with full, real copies.
  const links = path.join(standalone, out, 'node_modules');
  if (existsSync(links)) {
    for (const entry of readdirSync(links)) {
      const name = entry.replace(/-[0-9a-f]{16}$/, '');
      const full = path.join('node_modules', name);
      if (!existsSync(full)) continue;
      const pkg = path.join(standalone, 'node_modules', name);
      rmSync(pkg, { recursive: true, force: true });
      cpSync(full, pkg, { recursive: true, dereference: true });
      const link = path.join(links, entry);
      rmSync(link, { recursive: true, force: true });
      cpSync(full, link, { recursive: true, dereference: true });
    }
  }
  // Not used by CvMaker (Next image optimization) or not needed by the server.
  for (const p of ['sharp', '@img', 'electron', 'electron-builder']) {
    rmSync(path.join(standalone, 'node_modules', p), { recursive: true, force: true });
  }
  // Personal data never travels inside the app.
  for (const p of ['data', '.env', '.env.local'])
    rmSync(path.join(standalone, p), { recursive: true, force: true });
  if (!existsSync(path.join(standalone, 'server.js')))
    throw new Error('The standalone server was not generated');
}

/** Unpacked app folders electron-builder leaves next to the installers (mac/, mac-arm64/, mac-universal/). */
const unpackedApps = () =>
  existsSync(dist)
    ? readdirSync(dist)
        .filter((d) => /^mac/.test(d))
        .map((d) => path.join(dist, d, 'CvMaker.app'))
        .filter(existsSync)
    : [];

/** Removes unpacked apps and tells macOS to forget them, so they do not appear as extra installations. */
function removeUnpackedApps() {
  for (const app of unpackedApps()) {
    if (isMac && existsSync(LSREGISTER)) {
      try {
        execFileSync(LSREGISTER, ['-u', path.resolve(app)], { stdio: 'ignore' });
      } catch {
        // Not registered.
      }
    }
    rmSync(path.dirname(app), { recursive: true, force: true });
  }
}

function electronBuilder(target) {
  const electron = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version;
  // The app's version is the project's (package.json, bumped with `npm version`), not desktop/package.json's.
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  // --publish never: on CI, electron-builder would otherwise try to upload to GitHub itself after a push.
  // The Release workflow publishes the installers.
  run(
    `npx electron-builder --config electron-builder.yml -c.electronVersion=${electron} -c.extraMetadata.version=${version} --publish never ${target}`,
  );
}

const arch = process.arch === 'arm64' ? '--arm64' : '--x64';

buildServer();
if (args.has('--run')) {
  run('npx electron desktop');
} else if (args.has('--install')) {
  if (!isMac)
    throw new Error('--install is only for macOS. On Windows, run the installer from dist-desktop/.');
  electronBuilder(`--dir ${arch}`);
  const [app] = unpackedApps();
  const target = '/Applications/CvMaker.app';
  rmSync(target, { recursive: true, force: true });
  execFileSync('ditto', [app, target], { stdio: 'inherit' });
  removeUnpackedApps();
  console.log(`\nInstalled ${target}`);
} else if (args.has('--win')) {
  const onWindows = process.platform === 'win32';
  const canBuildInstaller = onWindows || process.arch === 'x64';
  // Writing the icon into CvMaker.exe needs Wine outside Windows: the release workflow builds on Windows.
  const editExe = onWindows ? '' : '-c.win.signAndEditExecutable=false ';
  electronBuilder(`${editExe}--win ${canBuildInstaller ? 'nsis zip' : 'zip'} --x64`);
} else {
  electronBuilder(isMac && args.has('--all-arch') ? '--mac --arm64 --x64' : arch);
  removeUnpackedApps();
  console.log(`\nInstallers are in ${dist}/`);
}

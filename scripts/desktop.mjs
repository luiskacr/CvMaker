// Compila CvMaker para la app de escritorio y genera el instalador.
//   node scripts/desktop.mjs          → instalador para este sistema (en dist-desktop/)
//   node scripts/desktop.mjs --dir    → solo la app, sin instalador (más rápido)
//   node scripts/desktop.mjs --run    → compila y abre la app sin empaquetar
//   node scripts/desktop.mjs --win    → Windows: instalador (requiere Windows o Rosetta en Mac) y versión portátil .zip
import { execSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'),
  args = process.argv.slice(2);
process.chdir(root);
const run = (cmd, env = {}) => execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...env } });
const out = '.next-desktop',
  standalone = path.join(out, 'standalone');

rmSync(out, { recursive: true, force: true });
run('npx next build', { CVMAKER_DIST: out, CVMAKER_STANDALONE: '1' });
// El modo standalone no copia los archivos estáticos: van junto al servidor.
cpSync(path.join(out, 'static'), path.join(standalone, out, 'static'), { recursive: true });
if (existsSync('public')) cpSync('public', path.join(standalone, 'public'), { recursive: true });
// Next deja enlaces simbólicos a los paquetes externos; el instalador necesita copias reales.
const links = path.join(standalone, out, 'node_modules');
if (existsSync(links))
  for (const f of readdirSync(links)) {
    const p = path.join(links, f);
    if (!lstatSync(p).isSymbolicLink()) continue;
    // El rastreo de Next copia solo parte de estos paquetes (a playwright-core le falta browsers.json): van completos.
    const name = f.replace(/-[0-9a-f]{16}$/, ''),
      full = path.join('node_modules', name);
    if (existsSync(full)) {
      rmSync(path.join(standalone, 'node_modules', name), { recursive: true, force: true });
      cpSync(full, path.join(standalone, 'node_modules', name), { recursive: true, dereference: true });
    }
    rmSync(p);
    cpSync(realpathSync(path.join(standalone, 'node_modules', name)), p, {
      recursive: true,
      dereference: true,
    });
  }
// Lo que no usa CvMaker (optimización de imágenes de Next) ni hace falta en el servidor.
for (const p of ['sharp', '@img', 'electron', 'electron-builder'])
  rmSync(path.join(standalone, 'node_modules', p), { recursive: true, force: true });
// Los datos nunca viajan dentro de la app.
for (const p of ['data', '.env', '.env.local'])
  rmSync(path.join(standalone, p), { recursive: true, force: true });
if (!existsSync(path.join(standalone, 'server.js'))) throw new Error('No se generó el servidor standalone');

if (args.includes('--run')) {
  run('npx electron desktop');
  process.exit(0);
}
const electron = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version;
const target = args.includes('--dir')
  ? '--dir'
  : args.includes('--win')
    ? `--win ${process.platform === 'win32' || process.arch === 'x64' ? 'nsis zip' : 'zip'} --x64`
    : '';
run(`npx electron-builder --config electron-builder.yml -c.electronVersion=${electron} ${target}`);

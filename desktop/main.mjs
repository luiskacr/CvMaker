// App de escritorio: arranca el servidor de CvMaker dentro de la app y lo muestra en una ventana propia.
// Los datos quedan en la carpeta de datos de la app (o en CVMAKER_DATA), como archivos.
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, utilityProcess } from 'electron';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.CVMAKER_PORT) || 4310,
  URL = `http://localhost:${PORT}`;
const here = import.meta.dirname,
  repo = path.resolve(here, '..');
const res = (...p) => (app.isPackaged ? path.join(process.resourcesPath, ...p) : null);
const serverJs = res('server', 'server.js') ?? path.join(repo, '.next-desktop', 'standalone', 'server.js');
const mcp = res('mcp.mjs') ?? path.join(repo, 'scripts', 'mcp.mjs');
const dataDir = process.env.CVMAKER_DATA ?? path.join(app.getPath('userData'), 'data');
const stateFile = path.join(app.getPath('userData'), 'window.json');
let win = null,
  server = null,
  quitting = false;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});

/** En Mac, una app abierta desde el Dock no hereda el PATH de la terminal: sin esto no encuentra claude, codex ni node. */
function fixPath() {
  if (process.platform === 'win32') return;
  try {
    const out = execFileSync(
      process.env.SHELL || '/bin/zsh',
      ['-ilc', 'printf "__CVPATH__%s__CVPATH__" "$PATH"'],
      { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const p = out.split('__CVPATH__')[1];
    if (p)
      process.env.PATH = [...new Set([...p.split(':'), ...(process.env.PATH ?? '').split(':')])]
        .filter(Boolean)
        .join(':');
  } catch {
    /* se queda con el PATH del sistema; el servidor también busca en las carpetas habituales */
  }
}

const alive = () =>
  fetch(`${URL}/api/people`).then(
    (r) => r.ok,
    () => false,
  );
async function startServer() {
  if (!existsSync(serverJs))
    throw new Error(`No se encontró el servidor (${serverJs}). Ejecute npm run desktop:build.`);
  mkdirSync(dataDir, { recursive: true });
  const logs = path.join(app.getPath('userData'), 'logs');
  mkdirSync(logs, { recursive: true });
  const log = createWriteStream(path.join(logs, 'server.log'), { flags: 'a' });
  log.write(`\n--- ${new Date().toISOString()} CvMaker ${app.getVersion()}\n`);
  server = utilityProcess.fork(serverJs, [], {
    cwd: path.dirname(serverJs),
    stdio: 'pipe',
    serviceName: 'CvMaker',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      HOSTNAME: '127.0.0.1',
      CVMAKER_DATA: dataDir,
      CVMAKER_MCP: mcp,
      CVMAKER_DESKTOP: '1',
    },
  });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);
  server.on('exit', (code) => {
    server = null;
    if (!quitting) {
      dialog.showErrorBox(
        'CvMaker se detuvo',
        `El servidor interno terminó (código ${code}). Detalles en ${path.join(logs, 'server.log')}`,
      );
      app.quit();
    }
  });
  for (let i = 0; i < 120; i++) {
    if (await alive()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`El servidor no respondió. Detalles en ${path.join(logs, 'server.log')}`);
}

const loadState = () => {
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch {
    return { width: 1440, height: 920 };
  }
};
const saveState = () => {
  if (!win || win.isDestroyed()) return;
  try {
    writeFileSync(stateFile, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
  } catch {
    /* sin importancia */
  }
};
const local = (u) => {
  try {
    const x = new globalThis.URL(u);
    return (x.hostname === 'localhost' || x.hostname === '127.0.0.1') && x.port === String(PORT);
  } catch {
    return false;
  }
};

function createWindow() {
  const s = loadState(),
    mac = process.platform === 'darwin';
  win = new BrowserWindow({
    x: s.x,
    y: s.y,
    width: s.width,
    height: s.height,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'CvMaker',
    backgroundColor: '#ffffff',
    ...(mac
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 16 } }
      : { autoHideMenuBar: true }),
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
      additionalArguments: [`--cvmaker-data=${dataDir}`],
    },
  });
  if (s.maximized) win.maximize();
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} CvMakerDesktop/${app.getVersion()}`);
  // Enlaces externos en el navegador de la persona; el PDF y lo local, en una ventana de la app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || local(url))
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { width: 900, height: 1000, autoHideMenuBar: true },
      };
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!local(url)) {
      e.preventDefault();
      if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
    }
  });
  win.once('ready-to-show', () => win.show());
  for (const ev of ['resize', 'move', 'close']) win.on(ev, saveState);
  win.on('close', (e) => {
    if (mac && !quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  void win.loadFile(path.join(here, 'loading.html'));
}

function menu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : []),
      {
        label: 'Archivo',
        submenu: [
          { label: 'Abrir en el navegador', click: () => shell.openExternal(URL) },
          { label: 'Abrir carpeta de datos', click: () => shell.openPath(dataDir) },
          { type: 'separator' },
          mac ? { role: 'close', label: 'Cerrar ventana' } : { role: 'quit', label: 'Salir' },
        ],
      },
      { role: 'editMenu', label: 'Edición' },
      {
        label: 'Ver',
        submenu: [
          { role: 'reload', label: 'Recargar' },
          { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
          { type: 'separator' },
          { role: 'resetZoom', label: 'Tamaño real' },
          { role: 'zoomIn', label: 'Acercar' },
          { role: 'zoomOut', label: 'Alejar' },
          { type: 'separator' },
          { role: 'togglefullscreen', label: 'Pantalla completa' },
        ],
      },
      { role: 'windowMenu', label: 'Ventana' },
    ]),
  );
}

ipcMain.handle('cvmaker:open-data', () => shell.openPath(dataDir));
ipcMain.handle('cvmaker:open-browser', () => shell.openExternal(URL));

app.on('before-quit', () => {
  quitting = true;
  saveState();
  server?.kill();
});
app.on('activate', () => {
  if (win) win.show();
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.whenReady().then(async () => {
  app.setName('CvMaker');
  menu();
  fixPath();
  createWindow();
  try {
    if (await alive()) {
      // Ya hay un CvMaker en ese puerto (por ejemplo, la versión web): no se puede abrir otro con otros datos.
      const r = await dialog.showMessageBox(win, {
        type: 'warning',
        buttons: ['Salir', 'Usar el que está abierto'],
        defaultId: 0,
        cancelId: 0,
        message: 'Ya hay un CvMaker abierto',
        detail: `Otro CvMaker (por ejemplo, la versión web) está usando ${URL}. Ciérrelo y vuelva a abrir la app, o use ese, con sus propios datos.`,
      });
      if (r.response === 0) {
        app.quit();
        return;
      }
    } else await startServer();
    await win.loadURL(URL);
  } catch (e) {
    dialog.showErrorBox('No se pudo abrir CvMaker', String(e?.message ?? e));
    app.quit();
  }
});

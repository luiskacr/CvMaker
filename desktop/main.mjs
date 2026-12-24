// Desktop app: starts the CvMaker server inside the app and shows it in its own window.
// Data stays in the app's data folder (or CVMAKER_DATA), as plain files.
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
// Windows and Linux: the window icon (when packaged, Windows also takes it from CvMaker.exe). On Windows the
// app id groups the windows under CvMaker's taskbar icon instead of Electron's.
const windowIcon = path.join(here, 'build', 'icon.png');
if (process.platform === 'win32') app.setAppUserModelId('cr.cvmaker.desktop');
/**
 * Menu and dialog texts, in desktop/locales/<lang>.json. The system language picks the file (English if
 * there is none). Called after the app is ready, because getLocale needs it.
 */
const messages = (() => {
  const cache = {};
  return (lang) => {
    if (!(lang in cache)) {
      try {
        cache[lang] = JSON.parse(readFileSync(path.join(here, 'locales', `${lang}.json`), 'utf8'));
      } catch {
        cache[lang] = null;
      }
    }
    return cache[lang];
  };
})();
const t = (key, params = {}) => {
  const lang = app.getLocale().split('-')[0];
  const text = messages(lang)?.[key] ?? messages('en')?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
};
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

/** On Mac, an app opened from the Dock does not inherit the terminal's PATH: without this it cannot find claude, codex or node. */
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
    // Keep the system PATH; the server also looks in the usual install folders.
  }
}

const alive = () =>
  fetch(`${URL}/api/people`).then(
    (r) => r.ok,
    () => false,
  );
async function startServer() {
  if (!existsSync(serverJs)) throw new Error(t('serverNotFoundRunNpmRun', { serverJs }));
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
      // Connected chat apps start the MCP server with this app's engine, so Node is not needed.
      CVMAKER_NODE: process.execPath,
      CVMAKER_DESKTOP: '1',
    },
  });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);
  server.on('exit', (code) => {
    server = null;
    if (!quitting) {
      dialog.showErrorBox(
        t('cvmakerStopped'),
        t('theInternalServerExitedCodeDetails', { code, path: path.join(logs, 'server.log') }),
      );
      app.quit();
    }
  });
  for (let i = 0; i < 120; i++) {
    if (await alive()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(t('theServerDidNotRespondDetails', { path: path.join(logs, 'server.log') }));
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
    // Not important: the window opens with default bounds next time.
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
      : { autoHideMenuBar: true, ...(existsSync(windowIcon) ? { icon: windowIcon } : {}) }),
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
  // External links open in the person's browser; PDFs and local pages open in an app window.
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
        label: t('file'),
        submenu: [
          { label: t('openInBrowser'), click: () => shell.openExternal(URL) },
          { label: t('openDataFolder'), click: () => shell.openPath(dataDir) },
          { type: 'separator' },
          mac ? { role: 'close', label: t('closeWindow') } : { role: 'quit', label: t('quit') },
        ],
      },
      { role: 'editMenu', label: t('edit') },
      {
        label: t('view'),
        submenu: [
          { role: 'reload', label: t('reload') },
          { role: 'toggleDevTools', label: t('developerTools') },
          { type: 'separator' },
          { role: 'resetZoom', label: t('actualSize') },
          { role: 'zoomIn', label: t('zoomIn') },
          { role: 'zoomOut', label: t('zoomOut') },
          { type: 'separator' },
          { role: 'togglefullscreen', label: t('fullScreen') },
        ],
      },
      { role: 'windowMenu', label: t('window') },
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
      // Another CvMaker is using the port (for example, the web version): a second one with other data cannot open.
      const r = await dialog.showMessageBox(win, {
        type: 'warning',
        buttons: [t('quit'), t('useTheOpenOne')],
        defaultId: 0,
        cancelId: 0,
        message: t('cvmakerIsAlreadyOpen'),
        detail: t('anotherCvmakerForExampleTheWeb', { URL }),
      });
      if (r.response === 0) {
        app.quit();
        return;
      }
    } else await startServer();
    await win.loadURL(URL);
  } catch (e) {
    dialog.showErrorBox(t('couldNotOpenCvmaker'), String(e?.message ?? e));
    app.quit();
  }
});

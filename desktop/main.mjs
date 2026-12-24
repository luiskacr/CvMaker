// Desktop app: starts the CvMaker server inside the app and shows it in its own window.
// Data stays in the app's data folder (or CVMAKER_DATA), as plain files.
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, utilityProcess } from 'electron';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { downloadUpdate, prepareInstall } from './updater.mjs';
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
/**
 * A new key on every launch: the server only shows personal data to requests that carry it, and only this
 * app's window gets it (as an HttpOnly cookie). Other programs and accounts on the computer cannot read
 * the data through localhost. "Open in browser" hands the key to the browser once (/api/session).
 */
const SESSION_KEY = randomBytes(32).toString('base64url');
const browserUrl = () => `${URL}/api/session?key=${SESSION_KEY}`;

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

// Any answer means a server is there: 403 is a CvMaker that asks for its own session key.
const alive = () =>
  fetch(`${URL}/api/people`).then(
    (r) => r.ok || r.status === 403,
    () => false,
  );
async function startServer() {
  if (!existsSync(serverJs)) throw new Error(t('serverNotFoundRunNpmRun', { serverJs }));
  // Personal data: only this account can open the folder.
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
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
      CVMAKER_SESSION_KEY: SESSION_KEY,
      CVMAKER_VERSION: app.getVersion(),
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
  // Navigation and new windows follow the rules in 'web-contents-created' (below).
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
          { label: t('openInBrowser'), click: () => shell.openExternal(browserUrl()) },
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

/** Only CvMaker's own pages may ask the app for anything. */
const fromApp = (e) => local(e.senderFrame?.url ?? '');
const handle = (channel, fn) =>
  ipcMain.handle(channel, (e, ...args) => {
    if (!fromApp(e)) throw new Error('forbidden');
    return fn(e, ...args);
  });

handle('cvmaker:open-data', () => shell.openPath(dataDir));
handle('cvmaker:open-browser', () => shell.openExternal(browserUrl()));

// --- Updates (see updater.mjs): the page asks; this process decides what to download and install. ---
const semverNewer = (a, b) => {
  const p = (v) =>
    v
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};
let pendingUpdate = null;
handle('cvmaker:update-download', async (e) => {
  const result = await downloadUpdate({
    current: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    execPath: process.execPath,
    dir: path.join(app.getPath('userData'), 'updates'),
    publicKeyPem: readFileSync(path.join(here, 'update-key.pem'), 'utf8'),
    newer: semverNewer,
    onProgress: (p) => e.sender.send('cvmaker:update-progress', p),
  });
  if (result.manual) {
    void shell.openExternal(result.manual);
    return { manual: true, version: result.version };
  }
  pendingUpdate = result;
  return { ready: true, version: result.version };
});
handle('cvmaker:update-install', async () => {
  if (!pendingUpdate) throw new Error('nothing-downloaded');
  const start = await prepareInstall(pendingUpdate, process.execPath);
  start();
  quitting = true;
  app.quit();
});

/**
 * Every web page the app shows (the main window, PDFs and windows it opens) follows the same rules: it can
 * only navigate within CvMaker, other links open in the person's browser, and embedded web views are refused.
 */
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || local(url))
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { width: 900, height: 1000, autoHideMenuBar: true },
      };
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    if (local(url)) return;
    e.preventDefault();
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
  });
  contents.on('will-redirect', (e, url) => {
    if (!local(url)) e.preventDefault();
  });
});

/** Permissions: only the microphone (voice answers in mock interviews), and only for CvMaker's pages. */
function limitPermissions() {
  const ses = session.defaultSession;
  const allowed = (permission, origin, details) =>
    local(origin) &&
    (permission === 'media'
      ? (details?.mediaTypes ?? ['audio']).every((m) => m === 'audio')
      : permission === 'clipboard-sanitized-write');
  ses.setPermissionRequestHandler((wc, permission, done, details) =>
    done(allowed(permission, details?.requestingUrl ?? wc.getURL(), details)),
  );
  ses.setPermissionCheckHandler((_wc, permission, origin, details) => allowed(permission, origin, details));
}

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
  limitPermissions();
  // The window carries the session key; the browser gets it through browserUrl().
  await session.defaultSession.cookies.set({
    url: URL,
    name: 'cvmaker_session',
    value: SESSION_KEY,
    httpOnly: true,
    sameSite: 'strict',
    expirationDate: Math.floor(Date.now() / 1000) + 86400 * 365,
  });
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
      // The other one keeps its own session key: it is opened where it already works, in the browser.
      if (r.response === 1) await shell.openExternal(URL);
      app.quit();
      return;
    }
    await startServer();
    await win.loadURL(URL);
  } catch (e) {
    dialog.showErrorBox(t('couldNotOpenCvmaker'), String(e?.message ?? e));
    app.quit();
  }
});

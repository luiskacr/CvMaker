// The only things the page can ask of the desktop app.
const { contextBridge, ipcRenderer } = require('electron');
const dataDir = (process.argv.find((a) => a.startsWith('--cvmaker-data=')) ?? '').slice(
  '--cvmaker-data='.length,
);
contextBridge.exposeInMainWorld('cvmaker', {
  desktop: true,
  platform: process.platform,
  dataDir,
  openData: () => ipcRenderer.invoke('cvmaker:open-data'),
  openBrowser: () => ipcRenderer.invoke('cvmaker:open-browser'),
  // Updates: download and verify the latest version, then install it (the app quits and reopens).
  updates: {
    download: () => ipcRenderer.invoke('cvmaker:update-download'),
    install: () => ipcRenderer.invoke('cvmaker:update-install'),
    onProgress: (fn) => {
      const listener = (_e, p) => fn(p);
      ipcRenderer.on('cvmaker:update-progress', listener);
      return () => ipcRenderer.removeListener('cvmaker:update-progress', listener);
    },
  },
});

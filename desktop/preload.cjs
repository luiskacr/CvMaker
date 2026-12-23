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
});

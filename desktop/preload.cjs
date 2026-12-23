// Lo único que la página puede pedirle a la app de escritorio.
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

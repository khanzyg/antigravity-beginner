const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cockpit', {
  copyText: (t) => ipcRenderer.invoke('copy-text', t),
  openWorkFolder: () => ipcRenderer.invoke('open-work-folder'),
  savePromptFile: (text) => ipcRenderer.invoke('save-prompt-file', { text }),
  launchAntigravity: () => ipcRenderer.invoke('launch-antigravity'),
  loadHistory: () => ipcRenderer.invoke('load-history'),
  saveHistory: (items) => ipcRenderer.invoke('save-history', items),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  onUpdate: (cb) => {
    ipcRenderer.on('update-available', (_e, info) => cb('available', info));
    ipcRenderer.on('update-downloaded', (_e, info) => cb('downloaded', info));
  }
});

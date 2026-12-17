const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cockpit', {
  copyText: (t) => ipcRenderer.invoke('copy-text', t),
  openWorkFolder: () => ipcRenderer.invoke('open-work-folder'),
  savePromptFile: (text) => ipcRenderer.invoke('save-prompt-file', { text }),
  launchAntigravity: () => ipcRenderer.invoke('launch-antigravity'),
  loadHistory: () => ipcRenderer.invoke('load-history'),
  saveHistory: (items) => ipcRenderer.invoke('save-history', items),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  agyCheck: () => ipcRenderer.invoke('agy-check'),
  agySend: (prompt, conversationId, allow) => ipcRenderer.invoke('agy-send', { prompt, conversationId, allow }),
  agyStop: () => ipcRenderer.invoke('agy-stop'),
  agyLogin: () => ipcRenderer.invoke('agy-login'),
  onAgyEvent: (cb) => ipcRenderer.on('agy-event', (_e, ev) => cb(ev)),
  onUpdate: (cb) => {
    ipcRenderer.on('update-available', (_e, info) => cb('available', info));
    ipcRenderer.on('update-downloaded', (_e, info) => cb('downloaded', info));
  }
});

const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cockpit', {
  copyText: (t) => ipcRenderer.invoke('copy-text', t),
  openWorkFolder: () => ipcRenderer.invoke('open-work-folder'),
  savePromptFile: (text) => ipcRenderer.invoke('save-prompt-file', { text }),
  launchAntigravity: () => ipcRenderer.invoke('launch-antigravity'),
  loadHistory: () => ipcRenderer.invoke('load-history'),
  saveHistory: (items) => ipcRenderer.invoke('save-history', items),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  appVersion: () => ipcRenderer.invoke('app-version'),
  agyCheck: () => ipcRenderer.invoke('agy-check'),
  agyUsage: () => ipcRenderer.invoke('agy-usage'),
  agySend: (prompt, conversationId, allow) => ipcRenderer.invoke('agy-send', { prompt, conversationId, allow }),
  agyStop: () => ipcRenderer.invoke('agy-stop'),
  agyPolish: (prompt) => ipcRenderer.invoke('agy-polish', { prompt }),
  agyPolishStop: () => ipcRenderer.invoke('agy-polish-stop'),
  agyLogin: () => ipcRenderer.invoke('agy-login'),
  onAgyEvent: (cb) => ipcRenderer.on('agy-event', (_e, ev) => cb(ev)),
  onUpdate: (cb) => {
    ['checking', 'none', 'available', 'downloaded', 'error'].forEach(kind =>
      ipcRenderer.on('update-' + kind, (_e, info) => cb(kind, info || {})));
  }
});

const { contextBridge, ipcRenderer } = require('electron');

// Every call resolves to { ok, value } or { ok: false, error }.
contextBridge.exposeInMainWorld('squawk', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  setKey: (id, key) => ipcRenderer.invoke('key:set', id, key),
  keyStatus: (ids) => ipcRenderer.invoke('key:status', ids),
  chat: (req) => ipcRenderer.invoke('ai:chat', req),
  listModels: (provider) => ipcRenderer.invoke('ai:models', provider),
  listAvatars: () => ipcRenderer.invoke('avatars:list'),
  saveFile: (name, text) => ipcRenderer.invoke('file:save', name, text),
});

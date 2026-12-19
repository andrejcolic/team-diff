const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('teamDiff', {
  getRanks: () => ipcRenderer.invoke('app:getRanks'),
  recognizeImage: (dataUrl) => ipcRenderer.invoke('ocr:recognize', dataUrl),
  recognizeRankAnchors: (payload) => ipcRenderer.invoke('ocr:recognizeRankAnchors', payload),
  recognizeNames: (nameDataUrls) => ipcRenderer.invoke('ocr:recognizeNames', nameDataUrls),
  generateMatchups: (players) => ipcRenderer.invoke('app:generate', players),
  copyChat: (result) => ipcRenderer.invoke('app:copyChat', result),
});

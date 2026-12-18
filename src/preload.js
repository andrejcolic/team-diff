const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('teamDiff', {
  getRanks: () => ipcRenderer.invoke('app:getRanks'),
  recognizeImage: (dataUrl) => ipcRenderer.invoke('ocr:recognize', dataUrl),
  recognizeLobby: (strips) => ipcRenderer.invoke('ocr:recognizeLobby', strips),
  generateMatchups: (players) => ipcRenderer.invoke('app:generate', players),
  copyChat: (result) => ipcRenderer.invoke('app:copyChat', result),
});

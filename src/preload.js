const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  windowControls: (action) => ipcRenderer.send('window-controls', action),
  getDesktopPath: () => ipcRenderer.invoke('get-desktop-path'),
  readDir: (path) => ipcRenderer.invoke('read-dir', path),
  openPath: (path) => ipcRenderer.invoke('open-path', path),
  createFolder: (path, name) => ipcRenderer.invoke('create-folder', path, name),
  createFile: (path, name) => ipcRenderer.invoke('create-file', path, name),
  deleteItem: (path) => ipcRenderer.invoke('delete-item', path),
  renameItem: (path, newName) => ipcRenderer.invoke('rename-item', path, newName),
  copyItem: (source, dest) => ipcRenderer.invoke('copy-item', source, dest),
  moveItem: (source, dest) => ipcRenderer.invoke('move-item', source, dest),
  platform: process.platform,
  // For dragging out of app
  startDrag: (fileName) => ipcRenderer.send('ondragstart', fileName)
});

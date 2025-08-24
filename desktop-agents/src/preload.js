const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Screen capture
  startScreenShare: () => ipcRenderer.invoke('start-screen-share'),
  onScreenSources: (callback) => ipcRenderer.on('screen-sources', callback),
  
  // Remote control
  toggleRemoteControl: (allow) => ipcRenderer.send('toggle-remote-control', allow),
  
  // Status updates
  onStatusUpdate: (callback) => ipcRenderer.on('status-update', callback),
  
  // File operations
  onFileReceived: (callback) => ipcRenderer.on('file-received', callback),
  
  // System info
  getPlatform: () => process.platform,
  getVersion: () => process.getSystemVersion(),
  
  // Remove listeners
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
});
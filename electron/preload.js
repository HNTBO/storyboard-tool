/**
 * Electron Preload Script
 *
 * This script runs in the renderer process before the web page loads.
 * It provides a secure bridge between the web app and Node.js APIs.
 *
 * Currently minimal since our app communicates via HTTP to the Express server.
 * Can be extended to expose native features like file dialogs, notifications, etc.
 */

const { contextBridge, ipcRenderer } = require('electron');

// Expose a minimal API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Platform detection
  platform: process.platform,
  isElectron: true,

  // App info
  getVersion: () => ipcRenderer.invoke('get-app-version'),

  // File system actions
  revealPath: (filePath) => ipcRenderer.invoke('reveal-path', filePath),
  getProjectsDir: () => ipcRenderer.invoke('get-projects-dir'),
  chooseProjectsDir: () => ipcRenderer.invoke('choose-projects-dir'),
  createStoryboardProject: (options) => ipcRenderer.invoke('create-storyboard-project', options),
  getAgentAccess: () => ipcRenderer.invoke('get-agent-access'),
  setAgentAccess: (options) => ipcRenderer.invoke('set-agent-access', options),
  startAgentPairing: () => ipcRenderer.invoke('start-agent-pairing'),
  cancelAgentPairing: () => ipcRenderer.invoke('cancel-agent-pairing'),
  revokeAgentToken: (options) => ipcRenderer.invoke('revoke-agent-token', options),
  rotateAgentToken: (options) => ipcRenderer.invoke('rotate-agent-token', options),

  // Native file dialog (for future use)
  // openFileDialog: (options) => ipcRenderer.invoke('open-file-dialog', options),
  // openFolderDialog: (options) => ipcRenderer.invoke('open-folder-dialog', options),

  // Notifications (for future use)
  // showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),
});

// Log that we're running in Electron
console.log('[Electron] Preload script loaded');
console.log('[Electron] Platform:', process.platform);

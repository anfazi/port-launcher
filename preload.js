const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  listProjects: () => ipcRenderer.invoke('projects:list'),
  addProject: (data) => ipcRenderer.invoke('projects:add', data),
  removeProject: (id) => ipcRenderer.invoke('projects:remove', id),
  updateProject: (data) => ipcRenderer.invoke('projects:update', data),
  getLogs: (id) => ipcRenderer.invoke('get-logs', id),
  toggle: (id, shouldRun) => ipcRenderer.send('toggle', { id, shouldRun }),
  setAutoClear: (value) => ipcRenderer.send('config:autoclear', value),

  checkPort: (port) => ipcRenderer.invoke('port:check', port),
  killPort: (pid) => ipcRenderer.invoke('port:kill', pid),
  listAllPorts: () => ipcRenderer.invoke('ports:list-all'),
  openPortInBrowser: (port) => ipcRenderer.invoke('port:open-in-browser', port),
  openCmd: (folderPath) => ipcRenderer.invoke('open-cmd', folderPath),
  pickFolder: () => ipcRenderer.invoke('dialog:pick-folder'),
  detectPort: (folderPath) => ipcRenderer.invoke('detect-port', folderPath),
  detectScripts: (folderPath) => ipcRenderer.invoke('detect-scripts', folderPath),
  listGroups: () => ipcRenderer.invoke('projects:list-groups'),

  laragonGetConfig: () => ipcRenderer.invoke('laragon:get-config'),
  laragonSaveConfig: (cfg) => ipcRenderer.invoke('laragon:save-config', cfg),
  laragonPickExe: () => ipcRenderer.invoke('laragon:pick-exe'),
  laragonStatus: () => ipcRenderer.invoke('laragon:status'),
  laragonOpen: () => ipcRenderer.invoke('laragon:open'),
  laragonReload: (target) => ipcRenderer.invoke('laragon:reload', target),
  laragonFindLogs: () => ipcRenderer.invoke('laragon:find-logs'),
  laragonTailLog: (filePath, fromOffset) => ipcRenderer.invoke('laragon:tail-log', { filePath, fromOffset }),

  onLog: (callback) => ipcRenderer.on('log', (event, payload) => callback(payload)),
  onLogClear: (callback) => ipcRenderer.on('log-clear', (event, payload) => callback(payload)),
  onStatus: (callback) => ipcRenderer.on('status', (event, payload) => callback(payload)),
  onProjectProgress: (callback) => ipcRenderer.on('project-progress', (event, payload) => callback(payload)),
});

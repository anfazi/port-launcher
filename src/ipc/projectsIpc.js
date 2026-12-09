// IPC surface for managing projects: CRUD, start/stop, logs, folder picking,
// port auto-detection, and opening a terminal in the project folder.

const fs = require('node:fs');
const { ipcMain, dialog } = require('electron');

const projectStore = require('../lib/projectStore');
const processManager = require('../lib/processManager');
const logStore = require('../lib/logStore');
const scriptDetector = require('../lib/scriptDetector');
const windowContext = require('../lib/windowContext');
const platform = require('../lib/platform');

function register() {
  ipcMain.handle('projects:list', () => {
    return projectStore.list().map((p) => ({ ...p, running: processManager.isRunning(p.id) }));
  });

  ipcMain.handle('projects:add', (event, data) => projectStore.add(data));

  ipcMain.handle('projects:remove', (event, id) => {
    processManager.stop(id);
    projectStore.remove(id);
    logStore.remove(id);
    return true;
  });

  ipcMain.handle('projects:update', (event, data) => projectStore.update(data));

  ipcMain.handle('get-logs', (event, id) => logStore.get(id));

  ipcMain.on('config:autoclear', (event, value) => logStore.setAutoClear(value));

  ipcMain.on('toggle', (event, { id, shouldRun }) => {
    if (shouldRun) {
      const project = projectStore.findById(id);
      if (project) processManager.start(project);
    } else {
      processManager.stop(id);
    }
  });

  ipcMain.handle('open-cmd', (event, folderPath) => {
    return platform.openTerminal(folderPath);
  });

  ipcMain.handle('dialog:pick-folder', async () => {
    const result = await dialog.showOpenDialog(windowContext.getWindow(), { properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('detect-port', (event, folderPath) => {
    if (!folderPath || !fs.existsSync(folderPath)) return [];
    return scriptDetector.detectPorts(folderPath);
  });

  ipcMain.handle('detect-scripts', (event, folderPath) => {
    if (!folderPath || !fs.existsSync(folderPath)) return [];
    return scriptDetector.detectPackageScripts(folderPath);
  });

  ipcMain.handle('projects:list-groups', () => projectStore.listGroups());
}

module.exports = { register };

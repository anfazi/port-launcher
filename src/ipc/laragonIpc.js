const path = require('node:path');
const fs = require('node:fs');
const { ipcMain, dialog } = require('electron');
const laragonConfigStore = require('../lib/laragonConfigStore');
const laragonStatus = require('../lib/laragonStatus');
const laragonControl = require('../lib/laragonControl');
const laragonLogs = require('../lib/laragonLogs');
const windowContext = require('../lib/windowContext');

function register() {
  ipcMain.handle('laragon:get-config', () => laragonConfigStore.get());

  ipcMain.handle('laragon:save-config', (event, cfg) => laragonConfigStore.save(cfg.laragonPath));

  ipcMain.handle('laragon:pick-exe', async () => {
    const result = await dialog.showOpenDialog(windowContext.getWindow(), {
      title: 'Select laragon.exe',
      properties: ['openFile'],
      filters: [{ name: 'Laragon Executable', extensions: ['exe'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('laragon:status', () => laragonStatus.getLaragonStatus());
  ipcMain.handle('laragon:open', () => laragonControl.open());
  ipcMain.handle('laragon:reload', (event, target) => laragonControl.reload(target));

  ipcMain.handle('laragon:find-logs', () => {
    const { laragonPath } = laragonConfigStore.get();
    if (!laragonPath) return [];
    const root = path.dirname(laragonPath);
    if (!fs.existsSync(root)) return [];
    return laragonLogs.findLogFiles(root);
  });

  ipcMain.handle('laragon:tail-log', (event, { filePath, fromOffset }) => {
    return laragonLogs.tailFileFromOffset(filePath, fromOffset);
  });
}

module.exports = { register };

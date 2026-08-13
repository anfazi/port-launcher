const { ipcMain } = require('electron');
const portUtils = require('../lib/portUtils');

function register() {
  ipcMain.handle('port:check', (event, port) => portUtils.checkPort(port));
  ipcMain.handle('ports:list-all', () => portUtils.listAllListeningPorts());
  ipcMain.handle('port:kill', (event, pid) => portUtils.killPid(pid));
}

module.exports = { register };

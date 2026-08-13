const { ipcMain, shell } = require('electron');
const portUtils = require('../lib/portUtils');

function register() {
  ipcMain.handle('port:check', (event, port) => portUtils.checkPort(port));
  ipcMain.handle('ports:list-all', () => portUtils.listAllListeningPorts());
  ipcMain.handle('port:kill', (event, pid) => portUtils.killPid(pid));

  // The renderer only ever sends a bare port number here (never a full
  // URL), so the http://localhost URL opened below is always built from a
  // validated integer - there is no user-controlled string reaching
  // shell.openExternal.
  ipcMain.handle('port:open-in-browser', (event, port) => {
    const portNumber = Number(port);
    if (!Number.isInteger(portNumber) || portNumber <= 0 || portNumber > 65535) {
      return { ok: false, error: 'Invalid port.' };
    }
    return shell.openExternal(`http://localhost:${portNumber}`).then(
      () => ({ ok: true, error: null }),
      (err) => ({ ok: false, error: err.message })
    );
  });
}

module.exports = { register };

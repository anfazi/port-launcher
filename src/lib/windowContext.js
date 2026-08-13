// Single point of access to the main BrowserWindow so other lib/ipc modules
// can push events to the renderer without each one taking a direct
// dependency on main.js (which would create circular requires).

let mainWindow = null;

function setWindow(win) {
  mainWindow = win;
}

function getWindow() {
  return mainWindow;
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

module.exports = { setWindow, getWindow, send };

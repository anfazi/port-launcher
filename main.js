const path = require('node:path');
const { app, BrowserWindow } = require('electron');

let windowContext;
let processManager;

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 720,
    minWidth: 700,
    minHeight: 500,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  windowContext.setWindow(win);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => processManager.stopAll());
}

app.whenReady().then(() => {
  require('./src/lib/legacyUserData').migrateFromLegacyFolder();

  // Required only once the app is ready: these modules resolve
  // app.getPath('userData') at load time to locate their JSON stores.
  windowContext = require('./src/lib/windowContext');
  processManager = require('./src/lib/processManager');
  require('./src/ipc/projectsIpc').register();
  require('./src/ipc/portsIpc').register();
  require('./src/ipc/laragonIpc').register();

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

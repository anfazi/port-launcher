// One-time migration: this app's package.json "name" changed from
// "yarn-toggle-electron" to "port-launcher", which moves Electron's
// userData folder to a new location. Copy over projects.json/laragon.json
// from the old folder (if present) so existing installs don't appear to
// lose their saved projects after the rename.

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const DATA_FILES = ['projects.json', 'laragon.json'];

function migrateFromLegacyFolder() {
  const oldDir = path.join(app.getPath('appData'), 'yarn-toggle-electron');
  const newDir = app.getPath('userData');
  if (oldDir === newDir || !fs.existsSync(oldDir)) return;

  DATA_FILES.forEach((file) => {
    const oldFile = path.join(oldDir, file);
    const newFile = path.join(newDir, file);
    if (fs.existsSync(oldFile) && !fs.existsSync(newFile)) {
      fs.mkdirSync(newDir, { recursive: true });
      fs.copyFileSync(oldFile, newFile);
    }
  });
}

module.exports = { migrateFromLegacyFolder };

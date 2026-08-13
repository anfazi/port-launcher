const path = require('node:path');
const { app } = require('electron');
const { readJson, writeJson } = require('./jsonStore');

const configFile = path.join(app.getPath('userData'), 'laragon.json');
const DEFAULT_LARAGON_PATH = 'C:\\laragon\\laragon.exe';

let config = readJson(configFile, { laragonPath: '' });
if (!config.laragonPath) {
  config.laragonPath = DEFAULT_LARAGON_PATH;
  writeJson(configFile, config);
}

function get() {
  return config;
}

function save(laragonPath) {
  config = { laragonPath: laragonPath || '' };
  writeJson(configFile, config);
  return config;
}

module.exports = { get, save };

// Minimal JSON-file persistence helper. Both projects.json and laragon.json
// were previously loaded/saved with near-identical fs try/catch boilerplate;
// this centralizes it so each store only declares its file name and default.

const fs = require('fs');
const path = require('path');

function readJson(filePath, defaultValue) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (e) {
    // Corrupt or unreadable file: fall back to the default rather than crash.
  }
  return defaultValue;
}

function writeJson(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
  } catch (e) {
    console.error(`Failed to write ${filePath}`, e);
  }
}

module.exports = { readJson, writeJson };

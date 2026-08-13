// Best-effort detection of the port a project's dev server listens on, by
// scanning common config/entry files for `.env` PORT= or `.listen(...)`.

const fs = require('node:fs');
const path = require('node:path');
const { PORT_DETECT_FILES } = require('../constants');

function detectPorts(folderPath) {
  const candidates = [];

  PORT_DETECT_FILES.forEach((relFile) => {
    const fullPath = path.join(folderPath, relFile);
    if (!fs.existsSync(fullPath)) return;
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');

      const envMatch = content.match(/^[ \t]*PORT[ \t]*=[ \t]*["']?(\d{2,5})/im);
      if (envMatch) candidates.push({ port: envMatch[1], source: relFile });

      const listenMatch = content.match(/\.listen\(\s*(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?["']?(\d{2,5})/);
      if (listenMatch) candidates.push({ port: listenMatch[1], source: relFile });
    } catch (e) {
      // Ignore files that fail to read.
      console.warn(`Failed to read ${fullPath}:`, e.message);
    }
  });

  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.port)) return false;
    seen.add(c.port);
    return true;
  });
}

// Reads the "scripts" section of package.json, if present, and returns each
// entry as a ready-to-run "npm run <name>" command the user can pick instead
// of typing one manually.
function detectPackageScripts(folderPath) {
  const packageJsonPath = path.join(folderPath, 'package.json');
  if (!fs.existsSync(packageJsonPath)) return [];

  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    if (!pkg.scripts || typeof pkg.scripts !== 'object') return [];
    return Object.keys(pkg.scripts).map((name) => ({
      name,
      command: `npm run ${name}`,
    }));
  } catch (e) {
    console.warn(`Failed to read ${packageJsonPath}:`, e.message);
    return [];
  }
}

module.exports = { detectPorts, detectPackageScripts };

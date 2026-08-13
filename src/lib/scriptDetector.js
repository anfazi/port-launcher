// Best-effort detection of the port a project's dev server listens on, by
// scanning common config/entry files for `.env` PORT= or `.listen(...)`.

const fs = require('fs');
const path = require('path');
const { PORT_DETECT_FILES } = require('../constants');

function detectPorts(folderPath) {
  const candidates = [];

  PORT_DETECT_FILES.forEach((relFile) => {
    const fullPath = path.join(folderPath, relFile);
    if (!fs.existsSync(fullPath)) return;
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');

      const envMatch = content.match(/(?:^|\n)\s*PORT\s*=\s*["']?(\d{2,5})["']?/i);
      if (envMatch) candidates.push({ port: envMatch[1], source: relFile });

      const listenMatch = content.match(/\.listen\(\s*(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?["']?(\d{2,5})["']?/);
      if (listenMatch) candidates.push({ port: listenMatch[1], source: relFile });
    } catch (e) {
      // Ignore files that fail to read.
    }
  });

  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.port)) return false;
    seen.add(c.port);
    return true;
  });
}

module.exports = { detectPorts };

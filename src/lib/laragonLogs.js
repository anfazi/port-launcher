// PHP/Apache/Nginx error log discovery + tailing.
//
// Log file locations vary depending on the installed version (e.g.
// bin\php\php-8.2.x\logs\php_error_log), so they are auto-scanned instead of
// hardcoded.

const fs = require('node:fs');
const path = require('node:path');
const { LOG_TAIL_MAX_BYTES, LOG_FILE_SCAN_LIMIT, LOG_FILE_SCAN_MAX_DEPTH, LARAGON_LOG_FILE_PATTERN, LARAGON_LOG_SKIP_DIRS } = require('../constants');

function findLogFiles(rootDir) {
  const results = [];

  function walk(dir, depth) {
    if (depth > LOG_FILE_SCAN_MAX_DEPTH || results.length > LOG_FILE_SCAN_LIMIT) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      console.warn(`Failed to read directory ${dir}:`, e.message);
      return;
    }
    for (const entry of entries) {
      if (results.length > LOG_FILE_SCAN_LIMIT) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (LARAGON_LOG_SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        walk(full, depth + 1);
      } else if (entry.isFile() && LARAGON_LOG_FILE_PATTERN.test(entry.name)) {
        results.push(full);
      }
    }
  }

  // Prioritize the tmp folder (common location for Laragon's php_error log) first.
  const tmpDir = path.join(rootDir, 'tmp');
  if (fs.existsSync(tmpDir)) walk(tmpDir, 0);
  walk(rootDir, 0);

  return [...new Set(results)];
}

const INITIAL_TAIL_MAX_LINES = 400;

function readBytesFrom(filePath, start, size) {
  const readSize = size - start;
  if (readSize <= 0) return [];
  const buffer = Buffer.alloc(readSize);
  const fd = fs.openSync(filePath, 'r');
  fs.readSync(fd, buffer, 0, readSize, start);
  fs.closeSync(fd);
  return buffer.toString('utf-8').split(/\r?\n/).filter((l) => l.length > 0);
}

// Reads only the part of the file that's new since fromOffset (byte). This
// makes "Clear" in the UI actually work: after Clear, the baseline offset
// advances to the file size at that moment, so the next poll only fetches
// genuinely new lines instead of re-reading old content. With no baseline
// yet (or if the file shrank below the baseline, e.g. got truncated), it
// falls back to the trailing chunk of the file, capped to the last N lines.
function tailFileFromOffset(filePath, fromOffset) {
  try {
    const size = fs.statSync(filePath).size;
    const hasValidBaseline = fromOffset != null && fromOffset <= size;

    if (hasValidBaseline) {
      return { lines: readBytesFrom(filePath, fromOffset, size), size };
    }

    const start = Math.max(0, size - LOG_TAIL_MAX_BYTES);
    const lines = readBytesFrom(filePath, start, size).slice(-INITIAL_TAIL_MAX_LINES);
    return { lines, size };
  } catch (e) {
    console.warn(`Failed to tail ${filePath}:`, e.message);
    return { lines: [], size: 0 };
  }
}

module.exports = { findLogFiles, tailFileFromOffset };

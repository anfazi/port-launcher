// In-memory log buffer per project, plus the hot-reload auto-clear behavior.

const windowContext = require('./windowContext');
const { MAX_LOG_LINES, RELOAD_MARKERS } = require('../constants');

const logsById = {};
let autoClearOnReload = true;

// Strip ANSI color codes (e.g. from NestJS/yarn) so logs are clean to read.
function stripAnsi(str) {
  // eslint-disable-next-line no-control-regex
  return str.replace(/[][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '');
}

function isReloadMarker(text) {
  return RELOAD_MARKERS.some((re) => re.test(text));
}

function setAutoClear(value) {
  autoClearOnReload = !!value;
}

function clear(id) {
  logsById[id] = [];
  windowContext.send('log-clear', { id });
}

function push(id, line) {
  const clean = stripAnsi(line);
  // Auto-wipe the moment a hot-reload begins so logs never accumulate and lag.
  if (autoClearOnReload && isReloadMarker(clean)) {
    clear(id);
  }
  const time = new Date().toLocaleTimeString('en-US');
  const full = `[${time}] ${clean}`;
  if (!logsById[id]) logsById[id] = [];
  logsById[id].push(full);
  if (logsById[id].length > MAX_LOG_LINES) logsById[id].shift();

  windowContext.send('log', { id, line: full });
}

function get(id) {
  return logsById[id] || [];
}

function remove(id) {
  delete logsById[id];
}

module.exports = { push, clear, get, remove, setAutoClear };

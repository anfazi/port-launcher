// Detects when a just-started project's dev server is actually up, two ways:
//
// 1. Watching its stdout for a line that names the port (fast path - most
//    dev servers print one, e.g. "Local: http://localhost:5173").
// 2. Polling which TCP ports are LISTENING under its process tree. The
//    spawned root process is usually a shell/yarn/npm wrapper, not the
//    actual server, so its descendants have to be walked - this is the
//    fallback for tools whose output doesn't match a known pattern.
//
// Whichever resolves first wins. All active watches share a single poll
// loop (one process-tree + port scan per tick, not one per project) so
// starting several projects at once (Run All) doesn't spawn a PowerShell
// process per project every tick. A per-watch timeout gives up waiting so
// the UI doesn't spin forever if neither method can confirm.

const { exec } = require('node:child_process');
const util = require('node:util');
const windowContext = require('./windowContext');
const projectStore = require('./projectStore');
const portUtils = require('./portUtils');
const { PORT_STARTUP_POLL_MS, PORT_STARTUP_TIMEOUT_MS, PORT_LOG_PATTERNS } = require('../constants');

const execAsync = util.promisify(exec);

function detectPortFromLine(line) {
  for (const pattern of PORT_LOG_PATTERNS) {
    const match = line.match(pattern);
    if (match) {
      const port = Number(match[1]);
      if (Number.isInteger(port) && port > 0 && port <= 65535) return port;
    }
  }
  return null;
}

async function getProcessTree() {
  const { stdout } = await execAsync(
    'powershell -NoProfile -Command "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId | ConvertTo-Csv -NoTypeInformation"',
    { maxBuffer: 1024 * 1024 * 10 }
  );
  const childrenByParent = new Map();
  stdout.split('\n').slice(1).forEach((line) => {
    const parts = line.replace(/"/g, '').trim().split(',');
    const pid = Number(parts[0]);
    const parentPid = Number(parts[1]);
    if (!Number.isFinite(pid) || !Number.isFinite(parentPid)) return;
    if (!childrenByParent.has(parentPid)) childrenByParent.set(parentPid, []);
    childrenByParent.get(parentPid).push(pid);
  });
  return childrenByParent;
}

function collectDescendants(childrenByParent, rootPid) {
  const found = new Set([rootPid]);
  const queue = [rootPid];
  while (queue.length) {
    const current = queue.pop();
    (childrenByParent.get(current) || []).forEach((pid) => {
      if (!found.has(pid)) {
        found.add(pid);
        queue.push(pid);
      }
    });
  }
  return found;
}

const watches = new Map(); // id -> { rootPid, expectedPort, timeoutTimer, resolved }
let sharedPollTimer = null;

function sendProgress(id, phase, port) {
  windowContext.send('project-progress', { id, phase, port: port || null });
}

function resolveWatch(id, port) {
  const watch = watches.get(id);
  if (!watch || watch.resolved) return;
  watch.resolved = true;
  clearTimeout(watch.timeoutTimer);
  watches.delete(id);

  if (port && !projectStore.findById(id)?.port) {
    projectStore.update({ id, port });
  }
  sendProgress(id, 'up', port);

  if (watches.size === 0 && sharedPollTimer) {
    clearInterval(sharedPollTimer);
    sharedPollTimer = null;
  }
}

async function pollTick() {
  if (watches.size === 0) return;

  let childrenByParent;
  let listening;
  try {
    [childrenByParent, listening] = await Promise.all([getProcessTree(), portUtils.listAllListeningPorts()]);
  } catch (e) {
    console.warn('Port-detection poll failed:', e.message);
    return;
  }

  for (const [id, watch] of watches) {
    if (watch.resolved) continue;
    const pids = collectDescendants(childrenByParent, watch.rootPid);
    const matches = listening.filter((entry) => pids.has(Number(entry.pid)));
    let foundPort = null;
    if (watch.expectedPort) {
      foundPort = matches.some((m) => m.port === watch.expectedPort) ? watch.expectedPort : null;
    } else if (matches.length > 0) {
      foundPort = matches[0].port;
    }
    if (foundPort) resolveWatch(id, foundPort);
  }
}

function beginWatch(project, child) {
  stopWatch(project.id);
  sendProgress(project.id, 'starting', null);

  const timeoutTimer = setTimeout(() => resolveWatch(project.id, project.port || null), PORT_STARTUP_TIMEOUT_MS);
  watches.set(project.id, {
    rootPid: child.pid,
    expectedPort: project.port || null,
    timeoutTimer,
    resolved: false,
  });

  if (!sharedPollTimer) sharedPollTimer = setInterval(pollTick, PORT_STARTUP_POLL_MS);
}

function observeLogLine(id, line) {
  if (!watches.has(id)) return;
  const port = detectPortFromLine(line);
  if (port) resolveWatch(id, port);
}

// Called when a project's process ends for any reason (stopped by the user,
// crashed, exited on its own). Always clears the renderer's "starting" state
// even if the port was never confirmed, so the spinner never gets stuck.
function stopWatch(id) {
  const watch = watches.get(id);
  if (!watch) return;
  clearTimeout(watch.timeoutTimer);
  watches.delete(id);
  if (!watch.resolved) sendProgress(id, 'up', null);

  if (watches.size === 0 && sharedPollTimer) {
    clearInterval(sharedPollTimer);
    sharedPollTimer = null;
  }
}

module.exports = { beginWatch, observeLogLine, stopWatch, detectPortFromLine };

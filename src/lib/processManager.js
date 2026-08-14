// Owns the lifecycle of user-defined project child processes.

const fs = require('node:fs');
const path = require('node:path');
const { spawn, exec } = require('node:child_process');
const logStore = require('./logStore');
const windowContext = require('./windowContext');
const portDetector = require('./portDetector');

const children = {}; // id -> child process

function sendStatus(id, running) {
  windowContext.send('status', { id, running });
}

function isRunning(id) {
  return !!children[id];
}

// `shell: true` normally lets Node ask Windows for its ComSpec, but that env
// var can be stale/wrong (moved Windows install, corrupted profile, a
// restricted service account) even when the machine has a perfectly good
// cmd.exe. SystemRoot/windir are set by the OS kernel itself for every
// process and are far less likely to be wrong, so try those before falling
// back to a bare 'cmd.exe' and letting Windows' own executable search do it.
function resolveWindowsShell() {
  const candidates = [
    process.env.ComSpec,
    process.env.SystemRoot && path.join(process.env.SystemRoot, 'System32', 'cmd.exe'),
    process.env.windir && path.join(process.env.windir, 'System32', 'cmd.exe'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'cmd.exe';
}

function start(project) {
  if (children[project.id]) {
    logStore.push(project.id, 'Already running.');
    return;
  }

  logStore.push(project.id, `Running: ${project.command} ${project.args.join(' ')}`);
  logStore.push(project.id, `Folder: ${project.path}`);

  const child = spawn(project.command, project.args, {
    cwd: project.path,
    shell: resolveWindowsShell(),
    windowsHide: true,
  });

  children[project.id] = child;
  sendStatus(project.id, true);
  portDetector.beginWatch(project, child);

  child.stdout.on('data', (data) => {
    const line = data.toString().trimEnd();
    logStore.push(project.id, line);
    portDetector.observeLogLine(project.id, line);
  });
  child.stderr.on('data', (data) => logStore.push(project.id, '[ERROR] ' + data.toString().trimEnd()));

  child.on('close', (code) => {
    portDetector.stopWatch(project.id);
    logStore.push(project.id, `Process exited with code ${code}`);
    delete children[project.id];
    sendStatus(project.id, false);
  });

  child.on('error', (err) => {
    portDetector.stopWatch(project.id);
    const message = err.code === 'ENOENT' && /cmd\.exe/i.test(err.path || '')
      ? `[FAILED TO START] Windows shell not found at "${err.path}". Your ComSpec/SystemRoot environment variables may be broken - see README Troubleshooting.`
      : '[FAILED TO START] ' + err.message;
    logStore.push(project.id, message);
    delete children[project.id];
    sendStatus(project.id, false);
  });
}

function stop(id) {
  const child = children[id];
  if (!child) return;

  portDetector.stopWatch(id);
  logStore.push(id, 'Stopping process...');
  // taskkill's own PID argument, sourced from our own spawned child - never
  // user-controlled input - so building the command string here is safe.
  exec(`taskkill /PID ${child.pid} /T /F`, (err) => {
    if (err) logStore.push(id, '[WARNING] ' + err.message);
  });

  delete children[id];
}

function stopAll() {
  Object.keys(children).forEach(stop);
}

module.exports = { start, stop, stopAll, isRunning };

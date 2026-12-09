// Owns the lifecycle of user-defined project child processes.

const { spawn } = require('node:child_process');
const logStore = require('./logStore');
const windowContext = require('./windowContext');
const portDetector = require('./portDetector');
const platform = require('./platform');

const children = {}; // id -> child process

function sendStatus(id, running) {
  windowContext.send('status', { id, running });
}

function isRunning(id) {
  return !!children[id];
}

function start(project) {
  if (children[project.id]) {
    logStore.push(project.id, 'Already running.');
    return;
  }

  logStore.push(project.id, `Running: ${project.command} ${project.args.join(' ')}`);
  logStore.push(project.id, `Folder: ${project.path}`);

  const child = spawn(project.command, project.args, platform.spawnOptions(project.path));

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
    logStore.push(project.id, platform.describeSpawnError(err));
    delete children[project.id];
    sendStatus(project.id, false);
  });
}

function stop(id) {
  const child = children[id];
  if (!child) return;

  portDetector.stopWatch(id);
  logStore.push(id, 'Stopping process...');
  // Kills the whole tree (taskkill /T on Windows, process-group signal elsewhere).
  platform.killTree(child.pid, (message) => logStore.push(id, '[WARNING] ' + message));

  delete children[id];
}

function stopAll() {
  Object.keys(children).forEach(stop);
}

module.exports = { start, stop, stopAll, isRunning };

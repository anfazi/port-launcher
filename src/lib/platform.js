// OS-specific process/port operations behind one interface, so the rest of
// the app never branches on process.platform.
//
//   Windows : netstat / tasklist / taskkill / PowerShell (CIM)
//   macOS   : lsof / ps / process-group signals
//   Linux   : same as macOS (best effort)
//
// Security note: no value derived from user input is ever interpolated into
// a shell string. Everything goes through execFile/spawn with argv arrays;
// PIDs and ports are validated as integers first.

const fs = require('node:fs');
const path = require('node:path');
const { exec, execFile, spawn } = require('node:child_process');
const util = require('node:util');

const execAsync = util.promisify(exec);
const execFileAsync = util.promisify(execFile);

const isWindows = process.platform === 'win32';
const isMac = process.platform === 'darwin';

const BIG_BUFFER = { maxBuffer: 1024 * 1024 * 10 };

function toPositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

// ---------------------------------------------------------------------------
// Shell used to run a project's command
// ---------------------------------------------------------------------------

// `shell: true` normally lets Node ask Windows for its ComSpec, but that env
// var can be stale/wrong even when the machine has a perfectly good cmd.exe.
// SystemRoot/windir are set by the OS kernel itself and are far more
// reliable, so try those before falling back to a bare 'cmd.exe'.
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

function resolveShell() {
  return isWindows ? resolveWindowsShell() : '/bin/sh';
}

// Options for spawning a project. On POSIX the child becomes its own process
// group leader (detached) so the whole tree can be signalled via -pid.
function spawnOptions(cwd) {
  const opts = { cwd, shell: resolveShell() };
  if (isWindows) opts.windowsHide = true;
  else opts.detached = true;
  return opts;
}

function describeSpawnError(err) {
  if (isWindows && err.code === 'ENOENT' && /cmd\.exe/i.test(err.path || '')) {
    return `[FAILED TO START] Windows shell not found at "${err.path}". Your ComSpec/SystemRoot environment variables may be broken - see README Troubleshooting.`;
  }
  return '[FAILED TO START] ' + err.message;
}

// ---------------------------------------------------------------------------
// Killing
// ---------------------------------------------------------------------------

// Kills a spawned project's whole process tree. `onError(message)` is called
// with a warning if the OS refused.
function killTree(pid, onError) {
  const numericPid = toPositiveInt(pid);
  if (numericPid === null || numericPid === 0) return;

  if (isWindows) {
    // Unchanged from the original implementation. numericPid is a validated
    // integer from our own spawned child, never user input.
    exec(`taskkill /PID ${numericPid} /T /F`, (err) => {
      if (err && onError) onError(err.message);
    });
    return;
  }

  // Negative pid = the process group created by `detached: true`.
  const signalGroup = (sig) => {
    try {
      process.kill(-numericPid, sig);
      return true;
    } catch (e) {
      if (e.code === 'ESRCH') return false; // already gone
      if (onError) onError(e.message);
      return false;
    }
  };

  if (!signalGroup('SIGTERM')) return;
  // Escalate if the group ignores SIGTERM.
  const timer = setTimeout(() => signalGroup('SIGKILL'), 3000);
  timer.unref();
}

// Kills a single arbitrary PID (Port Monitor / Check Port "Kill" button).
function killPid(pid) {
  return new Promise((resolve) => {
    const numericPid = toPositiveInt(pid);
    if (numericPid === null) {
      return resolve({ ok: false, error: 'Invalid PID.' });
    }
    if (isWindows) {
      // Unchanged from the original implementation.
      execFile('taskkill', ['/PID', String(numericPid), '/F'], (err) => {
        resolve({ ok: !err, error: err ? err.message : null });
      });
      return;
    }
    // kill(0) would signal our own process group, so 0 is never valid here.
    if (numericPid === 0) return resolve({ ok: false, error: 'Invalid PID.' });
    try {
      process.kill(numericPid, 'SIGKILL');
      resolve({ ok: true, error: null });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

// ---------------------------------------------------------------------------
// Port listing
// ---------------------------------------------------------------------------

// Every socket the OS reports (any protocol/state) as
// [{ port, pid, state, localAddress }]. On macOS/Linux, passing `port` scopes
// the lsof query to that port, which is far cheaper than listing every
// socket on the machine. Windows ignores it (netstat has no such filter) and
// the caller filters, exactly as before.
async function listAllPortEntries(port) {
  return isWindows ? listPortEntriesWindows() : listPortEntriesPosix(['-i', port != null ? `:${port}` : '']);
}

// Unchanged from the original implementation.
async function listPortEntriesWindows() {
  let stdout;
  try {
    ({ stdout } = await execAsync('netstat -ano'));
  } catch (e) {
    console.warn('netstat -ano failed:', e.message);
    return [];
  }
  if (!stdout) return [];

  const entries = [];
  stdout.split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const parts = line.split(/\s+/);
    const localAddress = parts[1] || '';
    const state = parts[3] || '';
    const pid = parts[parts.length - 1];
    const portMatch = localAddress.match(/:(\d+)$/);
    if (!portMatch) return;
    entries.push({ port: Number(portMatch[1]), pid, state, localAddress });
  });
  return entries;
}

// Parses `lsof -F pcPnT` output. One field per line: p<pid>, c<command>,
// P<proto>, n<name>, TST=<tcp state>. A new socket starts at each `n` line.
function parseLsofFields(stdout) {
  const entries = [];
  let pid = '';
  let processName = '';
  let protocol = '';
  let current = null;
  (stdout || '').split('\n').forEach((line) => {
    if (!line) return;
    const tag = line[0];
    const value = line.slice(1);
    if (tag === 'p') {
      pid = value;
      current = null;
    } else if (tag === 'c') {
      processName = value;
    } else if (tag === 'P') {
      protocol = value;
    } else if (tag === 'n') {
      const local = value.split('->')[0];
      const portMatch = local.match(/:(\d+)$/);
      current = null;
      if (!portMatch) return;
      current = { port: Number(portMatch[1]), pid, state: '', localAddress: local, protocol, processName };
      entries.push(current);
    } else if (tag === 'T' && current && value.startsWith('ST=')) {
      current.state = value.slice(3);
    }
  });
  return entries;
}

// `selector` is a list of lsof arguments built only from validated integers
// and fixed flags. -n/-P skip DNS and service-name lookups (the slow part of
// lsof); `+c 0` keeps full command names instead of truncating to 9 chars.
async function runLsof(selector) {
  const args = ['-nP', '+c', '0', ...selector.filter(Boolean), '-F', 'pcPnT'];
  try {
    const { stdout } = await execFileAsync('lsof', args, BIG_BUFFER);
    return parseLsofFields(stdout);
  } catch (e) {
    // lsof exits 1 when nothing matches but may still print partial results.
    if (e && e.stdout) return parseLsofFields(e.stdout);
    if (e && e.code !== 1) console.warn('lsof failed:', e.message);
    return [];
  }
}

function listPortEntriesPosix(selector) {
  // `-i` with an empty value means "all internet sockets".
  return runLsof(selector[1] === '' ? ['-i'] : selector);
}

// Unchanged from the original implementation (kept for Windows).
async function listListeningPortsWindows() {
  let stdout;
  try {
    ({ stdout } = await execAsync('netstat -ano -p TCP', BIG_BUFFER));
  } catch (e) {
    console.warn('netstat -ano -p TCP failed:', e.message);
    return [];
  }
  if (!stdout) return [];

  const results = [];
  stdout.split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    const parts = line.split(/\s+/);
    if (parts[0].toUpperCase() !== 'TCP') return;
    if (!line.toUpperCase().includes('LISTENING')) return;
    const localAddress = parts[1] || '';
    const pid = parts[parts.length - 1];
    const portMatch = localAddress.match(/:(\d+)$/);
    if (!portMatch) return;
    results.push({ port: Number(portMatch[1]), pid, localAddress });
  });

  const nameByPid = await windowsProcessNames();
  results.forEach((r) => {
    r.processName = nameByPid[r.pid] || 'Unknown';
  });
  return results;
}

// TCP sockets in LISTEN state, with owning PID and process name. On
// macOS/Linux `pids` (optional) restricts the scan to those processes, so
// watching a few freshly started servers never walks the whole machine.
async function listListeningPorts(pids) {
  if (isWindows) return listListeningPortsWindows();

  let selector = ['-a', '-iTCP', '-sTCP:LISTEN'];
  if (pids) {
    const valid = [...pids].map(toPositiveInt).filter((n) => n !== null && n > 0);
    if (valid.length === 0) return [];
    selector = [...selector, '-p', valid.join(',')];
  }
  const entries = await runLsof(selector);
  return entries.map((e) => ({ ...e, processName: e.processName || 'Unknown' }));
}

async function windowsProcessNames() {
  const nameByPid = {};
  try {
    const { stdout } = await execAsync('tasklist /FO CSV /NH', BIG_BUFFER);
    stdout.split('\n').forEach((line) => {
      const cols = line.split('","').map((c) => c.replace(/(^"|"$)/g, ''));
      if (cols.length >= 2) nameByPid[cols[1]] = cols[0];
    });
  } catch (e) {
    console.warn('tasklist failed:', e.message);
  }
  return nameByPid;
}

// ---------------------------------------------------------------------------
// Process tree: Map<parentPid, childPid[]>
// ---------------------------------------------------------------------------

async function getProcessTree() {
  const childrenByParent = new Map();
  const add = (pid, parentPid) => {
    if (!Number.isFinite(pid) || !Number.isFinite(parentPid)) return;
    if (!childrenByParent.has(parentPid)) childrenByParent.set(parentPid, []);
    childrenByParent.get(parentPid).push(pid);
  };

  if (isWindows) {
    // Unchanged from the original implementation.
    const { stdout } = await execAsync(
      'powershell -NoProfile -Command "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId | ConvertTo-Csv -NoTypeInformation"',
      BIG_BUFFER
    );
    stdout.split('\n').slice(1).forEach((line) => {
      const parts = line.replace(/"/g, '').trim().split(',');
      add(Number(parts[0]), Number(parts[1]));
    });
  } else {
    const { stdout } = await execFileAsync('ps', ['-A', '-o', 'pid=,ppid='], BIG_BUFFER);
    stdout.split('\n').forEach((line) => {
      const parts = line.trim().split(/\s+/);
      add(Number(parts[0]), Number(parts[1]));
    });
  }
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

// For each root PID, the TCP ports LISTENING anywhere in its process tree:
// Map<rootPid, [{ port, pid }]>.
//   Windows : process tree + full listening list in parallel, as before.
//   macOS   : read the (cheap) process tree first, then ask lsof only about
//             the PIDs that are actually descendants of a watched root.
async function findListeningPortsUnder(rootPids) {
  const result = new Map();
  if (isWindows) {
    const [tree, listening] = await Promise.all([getProcessTree(), listListeningPorts()]);
    rootPids.forEach((root) => {
      const pids = collectDescendants(tree, root);
      result.set(root, listening.filter((e) => pids.has(Number(e.pid))).sort((a, b) => a.port - b.port));
    });
    return result;
  }

  const tree = await getProcessTree();
  const pidsByRoot = new Map();
  const union = new Set();
  rootPids.forEach((root) => {
    const pids = collectDescendants(tree, root);
    pidsByRoot.set(root, pids);
    pids.forEach((pid) => union.add(pid));
  });
  const listening = await listListeningPorts(union);
  rootPids.forEach((root) => {
    const pids = pidsByRoot.get(root);
    result.set(root, listening.filter((e) => pids.has(Number(e.pid))).sort((a, b) => a.port - b.port));
  });
  return result;
}

// ---------------------------------------------------------------------------
// Terminal in folder
// ---------------------------------------------------------------------------

const WINDOWS_SHELL_METACHARACTERS = /[&|^<>]/;

function isSafeExistingDirectory(folderPath) {
  return (
    typeof folderPath === 'string' &&
    folderPath.length > 0 &&
    // cmd.exe's `start` re-parses the line, so & | ^ < > in a path would act
    // as command separators there. macOS/Linux pass the path as plain argv.
    !(isWindows && WINDOWS_SHELL_METACHARACTERS.test(folderPath)) &&
    fs.existsSync(folderPath) &&
    fs.statSync(folderPath).isDirectory()
  );
}

function openTerminal(folderPath) {
  return new Promise((resolve) => {
    if (!isSafeExistingDirectory(folderPath)) {
      return resolve({ ok: false, error: 'Folder path is invalid or does not exist.' });
    }

    if (isWindows) {
      try {
        const child = spawn('cmd.exe', ['/c', 'start', 'cmd.exe', '/K', `cd /d "${folderPath}"`], {
          windowsHide: true,
          detached: true,
        });
        child.unref();
        return resolve({ ok: true, error: null });
      } catch (e) {
        return resolve({ ok: false, error: e.message });
      }
    }

    if (isMac) {
      execFile('open', ['-a', 'Terminal', folderPath], (err) => {
        resolve({ ok: !err, error: err ? err.message : null });
      });
      return;
    }

    // Linux: try common terminal emulators until one launches.
    const attempts = [
      ['x-terminal-emulator', []],
      ['gnome-terminal', [`--working-directory=${folderPath}`]],
      ['konsole', ['--workdir', folderPath]],
      ['xfce4-terminal', [`--working-directory=${folderPath}`]],
      ['xterm', []],
    ];
    const tryNext = (i) => {
      if (i >= attempts.length) {
        return resolve({ ok: false, error: 'No supported terminal emulator found.' });
      }
      const [cmd, args] = attempts[i];
      const child = spawn(cmd, args, { cwd: folderPath, detached: true, stdio: 'ignore' });
      child.once('error', () => tryNext(i + 1));
      child.once('spawn', () => {
        child.unref();
        resolve({ ok: true, error: null });
      });
    };
    tryNext(0);
  });
}

module.exports = {
  isWindows,
  isMac,
  spawnOptions,
  describeSpawnError,
  killTree,
  killPid,
  listAllPortEntries,
  listListeningPorts,
  getProcessTree,
  findListeningPortsUnder,
  openTerminal,
  toPositiveInt,
};

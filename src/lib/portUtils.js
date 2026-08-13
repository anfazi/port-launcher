// Port inspection/kill utilities backed by Windows netstat/tasklist/taskkill.
//
// Security note: port numbers and PIDs both ultimately come from the
// renderer (user input, or a value echoed back from a previous scan). None
// of them are ever interpolated into a shell string here - netstat is run
// with no arguments derived from user input, and taskkill's PID argument is
// validated as a plain integer first. This avoids OS command injection via
// crafted port/PID values.

const { exec, execFile } = require('node:child_process');
const util = require('node:util');

const execAsync = util.promisify(exec);

function toPositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

// Parses every line of `netstat -ano`, regardless of protocol/state. Used by
// checkPort() to show anything bound to a given port (TCP or UDP, any
// state), matching what a user would see running the command manually.
async function listAllPortEntries() {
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

async function checkPort(port) {
  const targetPort = toPositiveInt(port);
  if (targetPort === null) return [];

  const entries = await listAllPortEntries();
  const seen = new Set();
  const results = [];
  entries
    .filter((e) => e.port === targetPort)
    .forEach((e) => {
      const key = e.pid + e.state;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({ pid: e.pid, state: e.state, localAddress: e.localAddress });
    });
  return results;
}

// Lists every TCP port currently in LISTENING state on the machine, with the
// owning PID and process name resolved via tasklist.
async function listAllListeningPorts() {
  let stdout;
  try {
    ({ stdout } = await execAsync('netstat -ano -p TCP', { maxBuffer: 1024 * 1024 * 10 }));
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

  const seen = new Set();
  const deduped = results.filter((r) => {
    const key = r.port + '_' + r.pid;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  deduped.sort((a, b) => a.port - b.port);

  let tasklistOut = '';
  try {
    ({ stdout: tasklistOut } = await execAsync('tasklist /FO CSV /NH', { maxBuffer: 1024 * 1024 * 10 }));
  } catch (e) {
    // Process names stay "Unknown" if tasklist fails.
    console.warn('tasklist failed:', e.message);
  }
  const nameByPid = {};
  tasklistOut.split('\n').forEach((line) => {
    const cols = line.split('","').map((c) => c.replace(/(^"|"$)/g, ''));
    if (cols.length >= 2) nameByPid[cols[1]] = cols[0];
  });
  deduped.forEach((r) => {
    r.processName = nameByPid[r.pid] || 'Unknown';
  });

  return deduped;
}

function killPid(pid) {
  return new Promise((resolve) => {
    const numericPid = toPositiveInt(pid);
    if (numericPid === null) {
      return resolve({ ok: false, error: 'Invalid PID.' });
    }
    execFile('taskkill', ['/PID', String(numericPid), '/F'], (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
}

module.exports = { checkPort, listAllListeningPorts, killPid };

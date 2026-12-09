// Port inspection/kill utilities. The OS-specific parts (netstat/tasklist on
// Windows, lsof on macOS/Linux) live in ./platform.
//
// Security note: port numbers and PIDs both ultimately come from the
// renderer. Neither is ever interpolated into a shell string - both are
// validated as plain integers and passed as argv.

const platform = require('./platform');

const toPositiveInt = platform.toPositiveInt;

async function checkPort(port) {
  const targetPort = toPositiveInt(port);
  if (targetPort === null) return [];

  const entries = await platform.listAllPortEntries(targetPort);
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

// Every TCP port currently LISTENING on the machine, with owning PID and
// process name.
async function listAllListeningPorts() {
  const listening = await platform.listListeningPorts();
  const seen = new Set();
  const deduped = listening
    .map((e) => ({ port: e.port, pid: e.pid, localAddress: e.localAddress, processName: e.processName }))
    .filter((r) => {
      const key = r.port + '_' + r.pid;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  deduped.sort((a, b) => a.port - b.port);
  return deduped;
}

const killPid = platform.killPid;

module.exports = { checkPort, listAllListeningPorts, killPid };

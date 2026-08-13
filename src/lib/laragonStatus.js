const util = require('util');
const { exec } = require('child_process');
const { LARAGON_SERVICES } = require('../constants');

const execAsync = util.promisify(exec);

async function getLaragonStatus() {
  let stdout = '';
  try {
    ({ stdout } = await execAsync('tasklist /FO CSV /NH', { maxBuffer: 1024 * 1024 * 10 }));
  } catch (e) {
    // tasklist failed: report every service as stopped rather than throwing.
  }
  const lower = stdout.toLowerCase();
  const running = new Set(LARAGON_SERVICES.filter((svc) => lower.includes(svc.exe.toLowerCase())).map((s) => s.key));

  return LARAGON_SERVICES.map((svc) => ({
    key: svc.key,
    label: svc.label,
    exe: svc.exe,
    running: running.has(svc.key),
  }));
}

module.exports = { getLaragonStatus };

// Launching/reloading Laragon itself. Uses execFile/spawn (argv arrays, no
// shell) so a laragon.exe path containing spaces or shell-special characters
// can never be interpreted as extra shell commands.

const fs = require('node:fs');
const { spawn, execFile } = require('node:child_process');
const laragonConfigStore = require('./laragonConfigStore');

const RELOAD_TARGETS = new Set(['nginx', 'apache']);

function requireLaragonExe() {
  const { laragonPath } = laragonConfigStore.get();
  if (!laragonPath || !fs.existsSync(laragonPath)) {
    return { error: 'laragon.exe path is not set or not found.' };
  }
  return { laragonPath };
}

function open() {
  const { laragonPath, error } = requireLaragonExe();
  if (error) return Promise.resolve({ ok: false, error });

  try {
    const child = spawn(laragonPath, [], { detached: true, stdio: 'ignore' });
    child.unref();
    return Promise.resolve({ ok: true, error: null });
  } catch (e) {
    return Promise.resolve({ ok: false, error: e.message });
  }
}

function reload(target) {
  const { laragonPath, error } = requireLaragonExe();
  if (error) return Promise.resolve({ ok: false, error });
  if (!RELOAD_TARGETS.has(target)) {
    return Promise.resolve({ ok: false, error: `Unsupported reload target: ${target}` });
  }

  return new Promise((resolve) => {
    execFile(laragonPath, ['reload', target], (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
}

module.exports = { open, reload };

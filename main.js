const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

let mainWindow;

// Project data is stored permanently in userData (persists after app is closed)
const dataDir = app.getPath('userData');
const dataFile = path.join(dataDir, 'projects.json');
const laragonConfigFile = path.join(dataDir, 'laragon.json');

let projects = [];       // [{ id, name, path, command, args: [] }]
let children = {};       // id -> child process
let logsById = {};       // id -> array of log lines
let laragonConfig = { laragonPath: '' };
let autoClearOnReload = true; // wipe accumulated logs on each hot-reload (toggled from UI)

function loadLaragonConfig() {
  try {
    if (fs.existsSync(laragonConfigFile)) {
      laragonConfig = JSON.parse(fs.readFileSync(laragonConfigFile, 'utf-8'));
    }
  } catch (e) {
    laragonConfig = { laragonPath: '' };
  }
}

function saveLaragonConfig() {
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(laragonConfigFile, JSON.stringify(laragonConfig, null, 2));
  } catch (e) {
    console.error('Failed to save laragon.json', e);
  }
}

function loadProjects() {
  try {
    if (fs.existsSync(dataFile)) {
      projects = JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    }
  } catch (e) {
    projects = [];
  }
}

function saveProjects() {
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(dataFile, JSON.stringify(projects, null, 2));
  } catch (e) {
    console.error('Failed to save projects.json', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 720,
    minWidth: 700,
    minHeight: 500,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('closed', () => {
    Object.keys(children).forEach(stopProcess);
  });
}

// Strip ANSI color codes (e.g. from NestJS/yarn) so logs are clean to read
function stripAnsi(str) {
  return str.replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '');
}

// Dev-server output that signals a hot-reload / restart is starting. When one
// of these appears we wipe the accumulated logs so they don't pile up (which
// was making the app lag) and the user only sees the fresh reload's output.
const RELOAD_MARKERS = [
  /file change detected/i,                     // tsc --watch / NestJS
  /restarting due to changes/i,                // nodemon
  /\[nodemon\]\s+starting/i,                    // nodemon
  /compiling\.\.\./i,                           // webpack / Next.js / Angular
  /\[vite\][^\r\n]*(hmr update|page reload)/i,  // vite
  /\bhmr\b[^\r\n]*update/i,                      // generic HMR
];

function isReloadMarker(text) {
  return RELOAD_MARKERS.some((re) => re.test(text));
}

function clearLogs(id) {
  logsById[id] = [];
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('log-clear', { id });
  }
}

function pushLog(id, line) {
  const clean = stripAnsi(line);
  // Auto-wipe the moment a hot-reload begins so logs never accumulate and lag
  if (autoClearOnReload && isReloadMarker(clean)) {
    clearLogs(id);
  }
  const time = new Date().toLocaleTimeString('en-US');
  const full = `[${time}] ${clean}`;
  if (!logsById[id]) logsById[id] = [];
  logsById[id].push(full);
  if (logsById[id].length > 2000) logsById[id].shift();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('log', { id, line: full });
  }
}

function sendStatus(id, running) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('status', { id, running });
  }
}

function startProcess(id) {
  const proj = projects.find((p) => p.id === id);
  if (!proj) return;
  if (children[id]) {
    pushLog(id, 'Already running.');
    return;
  }

  pushLog(id, `Running: ${proj.command} ${proj.args.join(' ')}`);
  pushLog(id, `Folder: ${proj.path}`);

  const child = spawn(proj.command, proj.args, {
    cwd: proj.path,
    shell: true,
    windowsHide: true,
  });

  children[id] = child;
  sendStatus(id, true);

  child.stdout.on('data', (data) => pushLog(id, data.toString().trimEnd()));
  child.stderr.on('data', (data) => pushLog(id, '[ERROR] ' + data.toString().trimEnd()));

  child.on('close', (code) => {
    pushLog(id, `Process exited with code ${code}`);
    delete children[id];
    sendStatus(id, false);
  });

  child.on('error', (err) => {
    pushLog(id, '[FAILED TO START] ' + err.message);
    delete children[id];
    sendStatus(id, false);
  });
}

function stopProcess(id) {
  const child = children[id];
  if (!child) return;

  pushLog(id, 'Stopping process...');
  const pid = child.pid;

  exec(`taskkill /PID ${pid} /T /F`, (err) => {
    if (err) pushLog(id, '[WARNING] ' + err.message);
  });

  delete children[id];
}

app.whenReady().then(() => {
  loadProjects();
  loadLaragonConfig();
  // If never set before, use the default path known from the user
  if (!laragonConfig.laragonPath) {
    laragonConfig.laragonPath = 'C:\\laragon\\laragon.exe';
    saveLaragonConfig();
  }
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ==== IPC HANDLERS ====

ipcMain.handle('projects:list', () => {
  return projects.map((p) => ({ ...p, running: !!children[p.id] }));
});

ipcMain.handle('projects:add', (event, { name, folderPath, commandLine, port }) => {
  const parts = commandLine.trim().split(/\s+/);
  const command = parts[0];
  const args = parts.slice(1);

  const proj = {
    id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    name: name || folderPath,
    path: folderPath,
    command,
    args,
    port: port ? Number(port) : null,
  };
  projects.push(proj);
  saveProjects();
  return proj;
});

ipcMain.handle('projects:remove', (event, id) => {
  stopProcess(id);
  projects = projects.filter((p) => p.id !== id);
  delete logsById[id];
  saveProjects();
  return true;
});

ipcMain.handle('projects:update', (event, { id, port }) => {
  const proj = projects.find((p) => p.id === id);
  if (!proj) return null;
  proj.port = port ? Number(port) : null;
  saveProjects();
  return proj;
});

ipcMain.handle('get-logs', (event, id) => {
  return logsById[id] || [];
});

ipcMain.on('config:autoclear', (event, value) => {
  autoClearOnReload = !!value;
});

ipcMain.on('toggle', (event, { id, shouldRun }) => {
  if (shouldRun) startProcess(id);
  else stopProcess(id);
});

// ==== PORT UTILITIES ====

function checkPort(port) {
  return new Promise((resolve) => {
    exec(`netstat -ano | findstr :${port}`, (err, stdout) => {
      if (err || !stdout || !stdout.trim()) return resolve([]);
      const lines = stdout.split('\n').map((l) => l.trim()).filter(Boolean);
      const seen = new Set();
      const results = [];
      lines.forEach((line) => {
        const parts = line.split(/\s+/);
        const localAddress = parts[1] || '';
        const state = parts[3] || '';
        const pid = parts[parts.length - 1];
        // only take lines that exactly match the port (avoid e.g. :30001 matching :3000)
        const portMatch = localAddress.match(/:(\d+)$/);
        if (!portMatch || Number(portMatch[1]) !== Number(port)) return;
        const key = pid + state;
        if (seen.has(key)) return;
        seen.add(key);
        results.push({ pid, state, localAddress });
      });
      resolve(results);
    });
  });
}

ipcMain.handle('port:check', async (event, port) => {
  return await checkPort(port);
});

// Lists every TCP port currently in LISTENING state on the machine,
// with the owning PID and process name resolved via tasklist.
function getAllListeningPorts() {
  return new Promise((resolve) => {
    exec('netstat -ano -p TCP', { maxBuffer: 1024 * 1024 * 10 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const lines = stdout.split('\n').map((l) => l.trim()).filter(Boolean);
      const results = [];
      lines.forEach((line) => {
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

      exec('tasklist /FO CSV /NH', { maxBuffer: 1024 * 1024 * 10 }, (err2, stdout2) => {
        const nameByPid = {};
        if (!err2 && stdout2) {
          stdout2.split('\n').forEach((line) => {
            const cols = line.split('","').map((c) => c.replace(/(^"|"$)/g, ''));
            if (cols.length >= 2) nameByPid[cols[1]] = cols[0];
          });
        }
        deduped.forEach((r) => { r.processName = nameByPid[r.pid] || 'Unknown'; });
        resolve(deduped);
      });
    });
  });
}

ipcMain.handle('ports:list-all', async () => {
  return await getAllListeningPorts();
});

ipcMain.handle('port:kill', async (event, pid) => {
  return new Promise((resolve) => {
    exec(`taskkill /PID ${pid} /F`, (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
});

ipcMain.handle('open-cmd', (event, folderPath) => {
  return new Promise((resolve) => {
    exec(`start cmd.exe /K "cd /d ${folderPath}"`, (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
});

// ==== DIALOG: PILIH FOLDER ====

ipcMain.handle('dialog:pick-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// ==== DETEKSI PORT OTOMATIS ====
// Ports are usually NOT in package.json (that's just a list of scripts).
// Ports are usually in .env files (PORT=xxxx) or directly in the
// entry point code such as app.listen(xxxx) / main.ts / server.js.

function detectPorts(folderPath) {
  const candidates = [];
  const filesToCheck = [
    '.env',
    '.env.local',
    '.env.development',
    '.env.development.local',
    'src/main.ts',
    'src/main.js',
    'src/index.ts',
    'src/index.js',
    'server.js',
    'index.js',
    'app.js',
  ];

  filesToCheck.forEach((relFile) => {
    const fullPath = path.join(folderPath, relFile);
    if (!fs.existsSync(fullPath)) return;
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');

      const envMatch = content.match(/(?:^|\n)\s*PORT\s*=\s*["']?(\d{2,5})["']?/i);
      if (envMatch) {
        candidates.push({ port: envMatch[1], source: relFile });
      }

      const listenMatch = content.match(/\.listen\(\s*(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?["']?(\d{2,5})["']?/);
      if (listenMatch) {
        candidates.push({ port: listenMatch[1], source: relFile });
      }
    } catch (e) {
      // ignore files that fail to read
    }
  });

  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.port)) return false;
    seen.add(c.port);
    return true;
  });
}

ipcMain.handle('detect-port', (event, folderPath) => {
  if (!folderPath || !fs.existsSync(folderPath)) return [];
  return detectPorts(folderPath);
});

// ==== LARAGON INTEGRATION ====

ipcMain.handle('laragon:get-config', () => laragonConfig);

ipcMain.handle('laragon:save-config', (event, cfg) => {
  laragonConfig = { laragonPath: cfg.laragonPath || '' };
  saveLaragonConfig();
  return laragonConfig;
});

ipcMain.handle('laragon:pick-exe', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Pilih laragon.exe',
    properties: ['openFile'],
    filters: [{ name: 'Laragon Executable', extensions: ['exe'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// List of common services used by Laragon, checked via process name in tasklist.
// This is the most reliable approach since Laragon has NO official CLI to
// show the status of all services at once.
const LARAGON_SERVICES = [
  { key: 'apache', label: 'Apache', exe: 'httpd.exe' },
  { key: 'nginx', label: 'Nginx', exe: 'nginx.exe' },
  { key: 'mysql', label: 'MySQL', exe: 'mysqld.exe' },
  { key: 'mariadb', label: 'MariaDB', exe: 'mariadbd.exe' },
  { key: 'postgresql', label: 'PostgreSQL', exe: 'postgres.exe' },
  { key: 'redis', label: 'Redis', exe: 'redis-server.exe' },
  { key: 'memcached', label: 'Memcached', exe: 'memcached.exe' },
  { key: 'mailpit', label: 'Mailpit', exe: 'mailpit.exe' },
  { key: 'mailhog', label: 'MailHog', exe: 'mailhog.exe' },
  { key: 'phpcgi', label: 'PHP (php-cgi)', exe: 'php-cgi.exe' },
];

function getLaragonStatus() {
  return new Promise((resolve) => {
    exec('tasklist /FO CSV /NH', { maxBuffer: 1024 * 1024 * 10 }, (err, stdout) => {
      const running = new Set();
      if (!err && stdout) {
        const lower = stdout.toLowerCase();
        LARAGON_SERVICES.forEach((svc) => {
          if (lower.includes(svc.exe.toLowerCase())) running.add(svc.key);
        });
      }
      resolve(
        LARAGON_SERVICES.map((svc) => ({
          key: svc.key,
          label: svc.label,
          exe: svc.exe,
          running: running.has(svc.key),
        }))
      );
    });
  });
}

ipcMain.handle('laragon:status', async () => {
  return await getLaragonStatus();
});

ipcMain.handle('laragon:open', () => {
  return new Promise((resolve) => {
    if (!laragonConfig.laragonPath || !fs.existsSync(laragonConfig.laragonPath)) {
      return resolve({ ok: false, error: 'laragon.exe path is not set or not found.' });
    }
    exec(`start "" "${laragonConfig.laragonPath}"`, (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
});

ipcMain.handle('laragon:reload', (event, target) => {
  return new Promise((resolve) => {
    if (!laragonConfig.laragonPath || !fs.existsSync(laragonConfig.laragonPath)) {
      return resolve({ ok: false, error: 'laragon.exe path is not set or not found.' });
    }
    exec(`"${laragonConfig.laragonPath}" reload ${target}`, (err) => {
      resolve({ ok: !err, error: err ? err.message : null });
    });
  });
});

// ==== LARAGON ERROR LOG FINDER + TAIL ====
// PHP/Apache/Nginx log file locations vary depending on the installed
// version (e.g. bin\php\php-8.2.x\logs\php_error_log), so they are
// auto-scanned instead of hardcoded.

function findLogFiles(rootDir) {
  const results = [];
  // Looser regex: catches error.log, error_log, php_error_log,
  // php_errors.log (plural), access.log, etc. - anything containing
  // the word "error" or "access" ending in .log
  const targetNames = /(error[\w.-]*\.log$|error_log$|php_error_log$|access\.log$)/i;
  const skipDirs = new Set(['www', 'node_modules', '.git', 'vendor', 'cache']);

  function walk(dir, depth) {
    if (depth > 6 || results.length > 40) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const entry of entries) {
      if (results.length > 40) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name.toLowerCase())) continue;
        walk(full, depth + 1);
      } else if (entry.isFile() && targetNames.test(entry.name)) {
        results.push(full);
      }
    }
  }

  // Prioritize the tmp folder (common location for Laragon's php_error log) first
  const tmpDir = path.join(rootDir, 'tmp');
  if (fs.existsSync(tmpDir)) {
    walk(tmpDir, 0);
  }
  walk(rootDir, 0);

  // Remove duplicates in case tmp got scanned twice
  return [...new Set(results)];
}

ipcMain.handle('laragon:find-logs', () => {
  if (!laragonConfig.laragonPath) return [];
  const root = path.dirname(laragonConfig.laragonPath);
  if (!fs.existsSync(root)) return [];
  return findLogFiles(root);
});

function tailFile(filePath, maxLines) {
  try {
    const stat = fs.statSync(filePath);
    const size = stat.size;
    const readSize = Math.min(size, 300 * 1024); // baca maksimal ~300KB terakhir
    const buffer = Buffer.alloc(readSize);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, readSize, size - readSize);
    fs.closeSync(fd);
    const content = buffer.toString('utf-8');
    const lines = content.split(/\r?\n/).filter((l) => l.length > 0);
    return { lines: lines.slice(-maxLines), size };
  } catch (e) {
    return { lines: [], size: 0 };
  }
}

// Read only the part of the file that's NEW since fromOffset (byte).
// This makes "Clear" in the UI actually work: after Clear, the baseline
// offset advances to the file size at that moment, so the next poll
// only fetches genuinely new lines instead of re-reading old content.
function tailFileFromOffset(filePath, fromOffset) {
  try {
    const stat = fs.statSync(filePath);
    const size = stat.size;

    if (fromOffset == null || fromOffset > size) {
      // No baseline yet, or file is smaller than offset (e.g. got truncated)
      return tailFile(filePath, 400);
    }

    const readSize = size - fromOffset;
    if (readSize <= 0) return { lines: [], size };

    const buffer = Buffer.alloc(readSize);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, readSize, fromOffset);
    fs.closeSync(fd);
    const content = buffer.toString('utf-8');
    const lines = content.split(/\r?\n/).filter((l) => l.length > 0);
    return { lines, size };
  } catch (e) {
    return { lines: [], size: 0 };
  }
}

ipcMain.handle('laragon:tail-log', (event, { filePath, fromOffset }) => {
  return tailFileFromOffset(filePath, fromOffset);
});

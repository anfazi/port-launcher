// "Project" view: sidebar list, per-project log panel, add-project form,
// and the live port indicator dots shown next to each project's port badge.

let projects = [];
let activeId = null;
let logsCache = {};

// Cap the in-memory log cache per project so a long dev session can't grow it
// without bound (the main source of lag). Matches the cap in main.js.
const MAX_LOG_LINES = 2000;
let logRenderScheduled = false;

const projectSearch = createLogSearchController(() => logsCache[activeId] || []);

// Auto-clear-on-reload preference (default on). Persisted locally and mirrored
// to the main process, which does the actual reload detection + wipe.
let autoClearOnReload = localStorage.getItem('autoClearOnReload') !== 'false';
if (window.api && window.api.setAutoClear) window.api.setAutoClear(autoClearOnReload);

// Rebuild the log view at most once per animation frame. Appending a node and
// forcing scroll on every incoming line caused a reflow per line, which janked
// hard during hot-reload bursts; coalescing keeps it smooth.
function scheduleLiveLogRender() {
  if (logRenderScheduled) return;
  logRenderScheduled = true;
  requestAnimationFrame(() => {
    logRenderScheduled = false;
    const logsBox = document.getElementById('logsBox');
    if (!logsBox) return;
    const nearBottom = logsBox.scrollHeight - logsBox.scrollTop - logsBox.clientHeight < 60;
    logsBox.textContent = (logsCache[activeId] || []).join('\n');
    if (nearBottom) logsBox.scrollTop = logsBox.scrollHeight;
  });
}

const projectListEl = document.getElementById('projectList');
const mainContent = document.getElementById('mainContent');

function renderProjectList() {
  projectListEl.innerHTML = '';
  projects.forEach((p) => {
    const item = document.createElement('div');
    item.className = 'project-item' + (p.id === activeId ? ' active' : '');
    item.innerHTML =
      '<div class="row1">' +
        '<span class="name" title="' + escapeHtml(p.name) + '">' + escapeHtml(p.name) + '</span>' +
        '<button class="remove-btn" data-id="' + p.id + '" title="Remove project">x</button>' +
      '</div>' +
      '<div class="path" title="' + escapeHtml(p.path) + '">' + escapeHtml(p.path) + '</div>' +
      '<div class="cmd">' + escapeHtml(p.command) + ' ' + escapeHtml(p.args.join(' ')) +
        (p.port ? ' <span class="port-badge">:' + p.port + '<span class="port-live-dot" data-port-live="' + p.port + '"></span></span>' : '') +
      '</div>' +
      '<div class="row2">' +
        '<div>' +
          '<span class="status-dot ' + (p.running ? 'running' : '') + '"></span>' +
          '<span class="status-text">' + (p.running ? 'Running' : 'Stopped') + '</span>' +
        '</div>' +
        '<label class="switch" onclick="event.stopPropagation()">' +
          '<input type="checkbox" ' + (p.running ? 'checked' : '') + ' data-toggle-id="' + p.id + '">' +
          '<span class="slider"></span>' +
        '</label>' +
      '</div>';
    item.addEventListener('click', () => selectProject(p.id));
    projectListEl.appendChild(item);
  });

  projectListEl.querySelectorAll('[data-toggle-id]').forEach((el) => {
    el.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-toggle-id');
      window.api.toggle(id, e.target.checked);
    });
  });

  projectListEl.querySelectorAll('.remove-btn').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-id');
      const ok = await showConfirm('Delete this project? Any running process will be stopped.');
      if (ok) {
        await window.api.removeProject(id);
        if (activeId === id) {
          activeId = null;
          mainContent.innerHTML = '<div class="empty-state"><div>Select or add a project on the left</div></div>';
        }
        await refreshProjects();
      }
    });
  });

  applyPortIndicators();
}

// ==== LIVE PORT INDICATOR (per project, in the sidebar) ====
let portStatusCache = {};

async function pollProjectPorts() {
  const ports = [...new Set(projects.filter((p) => p.port).map((p) => p.port))];
  for (const port of ports) {
    try {
      const results = await window.api.checkPort(port);
      portStatusCache[port] = results.length > 0;
    } catch (e) {
      // Ignore, keep previous cached value.
    }
  }
  applyPortIndicators();
}

function applyPortIndicators() {
  document.querySelectorAll('[data-port-live]').forEach((el) => {
    const port = el.getAttribute('data-port-live');
    const inUse = portStatusCache[port];
    el.classList.remove('in-use', 'free');
    if (inUse === undefined) return;
    el.classList.add(inUse ? 'in-use' : 'free');
    el.title = inUse ? ('Port ' + port + ' is in use') : ('Port ' + port + ' is free');
  });
}

async function selectProject(id) {
  stopAllTimers();
  laragonPanelActive = false;
  portMonitorPanelActive = false;
  document.getElementById('laragonCard').classList.remove('active');
  document.getElementById('portMonitorCard').classList.remove('active');

  activeId = id;
  renderProjectList();

  const tpl = document.getElementById('mainTemplate').content.cloneNode(true);
  mainContent.innerHTML = '';
  mainContent.appendChild(tpl);

  const proj = projects.find((p) => p.id === id);
  document.getElementById('mTitle').textContent = proj.name;
  document.getElementById('mSubtitle').textContent = proj.path + '   >   ' + proj.command + ' ' + proj.args.join(' ');

  if (!logsCache[id]) {
    logsCache[id] = await window.api.getLogs(id);
  }

  const logsBox = document.getElementById('logsBox');
  const searchInput = document.getElementById('searchInput');
  const searchCount = document.getElementById('searchCount');
  projectSearch.reset();
  projectSearch.render(logsBox, '');

  document.getElementById('btnCopy').addEventListener('click', () => {
    navigator.clipboard.writeText(logsCache[activeId].join('\n'));
  });

  document.getElementById('btnClear').addEventListener('click', () => {
    logsCache[activeId] = [];
    searchInput.value = '';
    projectSearch.reset();
    searchCount.textContent = '';
    projectSearch.render(logsBox, '');
  });

  const chkAutoClear = document.getElementById('chkAutoClear');
  if (chkAutoClear) {
    chkAutoClear.checked = autoClearOnReload;
    chkAutoClear.addEventListener('change', () => {
      autoClearOnReload = chkAutoClear.checked;
      localStorage.setItem('autoClearOnReload', String(autoClearOnReload));
      window.api.setAutoClear(autoClearOnReload);
    });
  }

  searchInput.addEventListener('input', () => projectSearch.search(searchInput.value, logsBox, searchCount));
  document.getElementById('btnNext').addEventListener('click', () => projectSearch.jump(1, logsBox, searchCount, searchInput.value));
  document.getElementById('btnPrev').addEventListener('click', () => projectSearch.jump(-1, logsBox, searchCount, searchInput.value));

  document.getElementById('btnOpenCmd').addEventListener('click', async () => {
    await window.api.openCmd(proj.path);
  });

  const btnCheckPort = document.getElementById('btnCheckPort');
  updateCheckPortLabel(proj);
  btnCheckPort.addEventListener('click', async () => {
    const current = projects.find((p) => p.id === activeId);
    if (!current.port) {
      const input = await showPrompt("This project doesn't have a port yet. Enter a port number:", 'e.g. 3000');
      if (!input) return;
      const updated = await window.api.updateProject({ id: activeId, port: input });
      if (updated) {
        current.port = updated.port;
        const idx = projects.findIndex((p) => p.id === activeId);
        if (idx >= 0) projects[idx] = { ...projects[idx], port: updated.port };
        updateCheckPortLabel(current);
      }
      return;
    }
    checkPortStatus(current.port);
  });

  logsBox.scrollTop = logsBox.scrollHeight;
}

function updateCheckPortLabel(proj) {
  const btnCheckPort = document.getElementById('btnCheckPort');
  if (!btnCheckPort) return;
  btnCheckPort.textContent = proj.port ? ('Check Port :' + proj.port) : 'Set Port';
  btnCheckPort.disabled = false;
  btnCheckPort.style.opacity = '1';
  btnCheckPort.style.cursor = 'pointer';
}

async function checkPortStatus(port) {
  const box = document.getElementById('portStatus');
  box.classList.add('show');
  box.textContent = 'Checking port ' + port + '...';

  const results = await window.api.checkPort(port);

  if (results.length === 0) {
    box.innerHTML = '<span class="free">Port ' + port + ' is free, no process is using it.</span>';
    return;
  }

  let html = '<div>Port ' + port + ' is in use:</div>';
  results.forEach((r) => {
    html += '<div class="pid-line">' +
      '<span>PID ' + escapeHtml(r.pid) + ' &middot; ' + escapeHtml(r.state) + ' &middot; ' + escapeHtml(r.localAddress) + '</span>' +
      '<button data-kill-pid="' + escapeHtml(r.pid) + '">Kill</button>' +
    '</div>';
  });
  box.innerHTML = html;

  box.querySelectorAll('[data-kill-pid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = btn.getAttribute('data-kill-pid');
      btn.disabled = true;
      btn.textContent = 'Killing...';
      const res = await window.api.killPort(pid);
      if (res.ok) {
        checkPortStatus(port);
      } else {
        btn.textContent = 'Failed';
      }
    });
  });
}

async function refreshProjects() {
  projects = await window.api.listProjects();
  renderProjectList();
}

document.getElementById('btnBrowse').addEventListener('click', async () => {
  const folder = await window.api.pickFolder();
  if (!folder) return;
  document.getElementById('inPath').value = folder;
  await runPortDetection(folder);
});

document.getElementById('inPath').addEventListener('blur', async (e) => {
  const folder = e.target.value.trim();
  if (folder) await runPortDetection(folder);
});

async function runPortDetection(folder) {
  const suggestBox = document.getElementById('portSuggest');
  suggestBox.innerHTML = '<span class="hint">Detecting port...</span>';
  const candidates = await window.api.detectPort(folder);
  if (!candidates || candidates.length === 0) {
    suggestBox.innerHTML = '<span class="hint">Port not auto-detected, enter it manually if known.</span>';
    return;
  }
  suggestBox.innerHTML = '';
  const label = document.createElement('span');
  label.className = 'hint';
  label.textContent = 'Detected:';
  suggestBox.appendChild(label);
  candidates.forEach((c) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = c.port + ' (' + c.source + ')';
    chip.addEventListener('click', () => {
      document.getElementById('inPort').value = c.port;
    });
    suggestBox.appendChild(chip);
  });
}

document.getElementById('btnAdd').addEventListener('click', async () => {
  const name = document.getElementById('inName').value.trim();
  const folderPath = document.getElementById('inPath').value.trim();
  const commandLine = document.getElementById('inCommand').value.trim();
  const port = document.getElementById('inPort').value.trim();

  if (!folderPath || !commandLine) {
    await showAlert('Folder Path and Command are required.');
    return;
  }

  await window.api.addProject({ name: name || folderPath, folderPath, commandLine, port });
  document.getElementById('inName').value = '';
  document.getElementById('inPath').value = '';
  document.getElementById('inCommand').value = '';
  document.getElementById('inPort').value = '';
  document.getElementById('portSuggest').innerHTML = '';
  await refreshProjects();
});

// "Project" view: the default landing view. Shows every project as a
// grouped, searchable card grid (openProjectOverview), and a per-project
// log detail panel (selectProject) when a card is opened.

let projects = [];
let activeId = null; // set only while viewing a single project's detail panel
let projectViewMode = 'overview'; // 'overview' | 'detail'
let projectSearchTerm = '';
const collapsedGroups = new Set();
const startingIds = new Set(); // project ids waiting for their server's port to come up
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

const mainContent = document.getElementById('mainContent');

function renderCurrentProjectsView() {
  if (projectViewMode === 'overview') renderProjectOverview();
}

// ==== PROJECT OVERVIEW (grouped, searchable card grid) ====

function openProjectOverview() {
  stopAllTimers();
  projectViewMode = 'overview';
  activeId = null;
  setActiveNav('projects');

  const tpl = document.getElementById('projectsOverviewTemplate').content.cloneNode(true);
  mainContent.innerHTML = '';
  mainContent.appendChild(tpl);

  const searchInput = document.getElementById('projectSearchInput');
  searchInput.value = projectSearchTerm;
  searchInput.addEventListener('input', () => {
    projectSearchTerm = searchInput.value;
    renderProjectOverview();
  });

  setIcon('btnRunAllIcon', 'play');
  setIcon('btnStopAllIcon', 'stop');

  document.getElementById('btnRunAllProjects').addEventListener('click', () => {
    projects.filter((p) => !p.running).forEach((p) => window.api.toggle(p.id, true));
  });

  document.getElementById('btnStopAllProjects').addEventListener('click', async () => {
    const running = projects.filter((p) => p.running);
    if (running.length === 0) return;
    const ok = await showConfirm('Stop all ' + running.length + ' running project' + (running.length === 1 ? '' : 's') + '?');
    if (ok) running.forEach((p) => window.api.toggle(p.id, false));
  });

  renderProjectOverview();
}

function matchesProjectSearch(project, term) {
  if (!term) return true;
  const haystack = [project.name, project.path, project.command, project.group || '']
    .join(' ')
    .toLowerCase();
  return haystack.includes(term.toLowerCase());
}

function groupProjects(list) {
  const groups = new Map();
  list.forEach((p) => {
    const key = p.group || 'Ungrouped';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  });
  const names = [...groups.keys()].sort((a, b) => {
    if (a === 'Ungrouped') return 1;
    if (b === 'Ungrouped') return -1;
    return a.localeCompare(b);
  });
  return names.map((name) => ({ name, items: groups.get(name) }));
}

function browserButtonHtml(p) {
  const canOpen = !!p.port && p.running;
  const title = !p.port
    ? 'Set a port (Edit) to enable'
    : p.running
      ? 'Open :' + p.port + ' in browser'
      : 'Start the project to open in browser';
  return (
    '<button class="card-icon-btn card-browser-btn" data-open-port="' + (p.port || '') + '" title="' + escapeHtml(title) + '"' +
      (canOpen ? '' : ' disabled') +
    '>' + ICONS.globe + '</button>'
  );
}

function statusHtml(p) {
  if (startingIds.has(p.id)) {
    return (
      '<span class="progress-bar"><span class="progress-bar-fill"></span></span>' +
      '<span class="status-text">Starting&hellip;</span>'
    );
  }
  return (
    '<span class="status-dot ' + (p.running ? 'running' : '') + '"></span>' +
    '<span class="status-text">' + (p.running ? 'Running' : 'Stopped') + '</span>'
  );
}

function renderProjectCardHtml(p) {
  return (
    '<div class="project-item project-card" data-open-id="' + p.id + '">' +
      '<div class="row1">' +
        '<span class="name" title="' + escapeHtml(p.name) + '">' + escapeHtml(p.name) + '</span>' +
        '<label class="switch" onclick="event.stopPropagation()">' +
          '<input type="checkbox" ' + (p.running ? 'checked' : '') + ' data-toggle-id="' + p.id + '">' +
          '<span class="slider"></span>' +
        '</label>' +
      '</div>' +
      '<div class="path" title="' + escapeHtml(p.path) + '">' + escapeHtml(p.path) + '</div>' +
      '<div class="detail-badges">' +
        '<span class="badge-pill badge-script" title="' + escapeHtml(p.command + ' ' + p.args.join(' ')) + '">' +
          escapeHtml(p.command) + ' ' + escapeHtml(p.args.join(' ')) +
        '</span>' +
        (p.port
          ? '<span class="badge-pill badge-port">:' + p.port + '<span class="port-live-dot" data-port-live="' + p.port + '"></span></span>'
          : '') +
      '</div>' +
      '<div class="row2">' +
        '<div>' + statusHtml(p) + '</div>' +
        '<div class="row2-actions">' +
          browserButtonHtml(p) +
          '<button class="card-icon-btn card-edit-btn" data-edit-id="' + p.id + '" title="Edit project">' + ICONS.pencil + '</button>' +
          '<button class="card-icon-btn remove-btn" data-id="' + p.id + '" title="Remove project">' + ICONS.trash + '</button>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

function wireProjectCardEvents(container) {
  container.querySelectorAll('[data-open-id]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.card-icon-btn, .switch')) return;
      selectProject(card.getAttribute('data-open-id'));
    });
  });

  container.querySelectorAll('[data-toggle-id]').forEach((el) => {
    el.addEventListener('change', (e) => {
      window.api.toggle(e.target.getAttribute('data-toggle-id'), e.target.checked);
    });
  });

  container.querySelectorAll('.remove-btn').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-id');
      const ok = await showConfirm('Delete this project? Any running process will be stopped.');
      if (ok) {
        await window.api.removeProject(id);
        await refreshProjects();
      }
    });
  });

  container.querySelectorAll('.card-edit-btn').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditModal(el.getAttribute('data-edit-id'));
    });
  });

  container.querySelectorAll('.card-browser-btn').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      window.api.openPortInBrowser(el.getAttribute('data-open-port'));
    });
  });

  container.querySelectorAll('.group-title-toggle').forEach((el) => {
    el.addEventListener('click', () => {
      const groupName = el.getAttribute('data-group-toggle');
      if (collapsedGroups.has(groupName)) {
        collapsedGroups.delete(groupName);
      } else {
        collapsedGroups.add(groupName);
      }
      renderProjectOverview();
    });
  });

  container.querySelectorAll('.group-run-btn').forEach((el) => {
    el.addEventListener('click', () => {
      const groupName = el.getAttribute('data-group');
      projectsInGroup(groupName)
        .filter((p) => !p.running)
        .forEach((p) => window.api.toggle(p.id, true));
    });
  });

  container.querySelectorAll('.group-stop-btn').forEach((el) => {
    el.addEventListener('click', async () => {
      const groupName = el.getAttribute('data-group');
      const running = projectsInGroup(groupName).filter((p) => p.running);
      if (running.length === 0) return;
      const ok = await showConfirm('Stop all ' + running.length + ' running project' + (running.length === 1 ? '' : 's') + ' in "' + groupName + '"?');
      if (ok) running.forEach((p) => window.api.toggle(p.id, false));
    });
  });
}

function projectsInGroup(groupName) {
  return projects.filter((p) => (p.group || 'Ungrouped') === groupName);
}

function renderProjectOverview() {
  const listEl = document.getElementById('projectOverviewList');
  if (!listEl) return;

  const filtered = projects.filter((p) => matchesProjectSearch(p, projectSearchTerm));

  const countEl = document.getElementById('projectOverviewCount');
  if (countEl) countEl.textContent = filtered.length + ' project' + (filtered.length === 1 ? '' : 's');

  if (projects.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><div>No projects yet. Add one from the sidebar.</div></div>';
    return;
  }
  if (filtered.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><div>No projects match your search.</div></div>';
    return;
  }

  listEl.innerHTML = groupProjects(filtered)
    .map((group) => {
      const collapsed = collapsedGroups.has(group.name);
      return (
        '<div class="group-section' + (collapsed ? ' collapsed' : '') + '">' +
          '<div class="group-header">' +
            '<div class="section-title group-title-toggle" data-group-toggle="' + escapeHtml(group.name) + '">' +
              '<span class="group-chevron">' + ICONS.chevron + '</span>' +
              escapeHtml(group.name) + ' <span class="group-count">(' + group.items.length + ')</span>' +
            '</div>' +
            '<div class="group-actions">' +
              '<button class="group-run-btn" data-group="' + escapeHtml(group.name) + '" title="Run all in ' + escapeHtml(group.name) + '">' + ICONS.play + '</button>' +
              '<button class="group-stop-btn" data-group="' + escapeHtml(group.name) + '" title="Stop all in ' + escapeHtml(group.name) + '">' + ICONS.stop + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="project-grid">' + group.items.map(renderProjectCardHtml).join('') + '</div>' +
        '</div>'
      );
    })
    .join('');

  wireProjectCardEvents(listEl);
  applyPortIndicators();
}

// ==== LIVE PORT INDICATOR (per project, shown on the port badge) ====
let portStatusCache = {};

async function pollProjectPorts() {
  const ports = [...new Set(projects.filter((p) => p.port).map((p) => p.port))];
  for (const port of ports) {
    try {
      const results = await window.api.checkPort(port);
      portStatusCache[port] = results.length > 0;
    } catch (e) {
      console.warn('Failed to poll port ' + port + ':', e);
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

// ==== PROJECT DETAIL (log panel for a single project) ====

async function selectProject(id) {
  stopAllTimers();
  projectViewMode = 'detail';
  activeId = id;
  setActiveNav('projects');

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

  setIcon('btnEditProjectIcon', 'pencil');
  document.getElementById('btnBackToProjects').addEventListener('click', () => openProjectOverview());
  document.getElementById('btnEditProject').addEventListener('click', () => openEditModal(activeId));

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
  btnCheckPort.addEventListener('click', () => {
    const current = projects.find((p) => p.id === activeId);
    if (current.port) checkPortStatus(current.port);
  });

  logsBox.scrollTop = logsBox.scrollHeight;
}

// Setting a port now happens through the Edit Project form, so this button
// only makes sense - and only shows - once a project actually has one.
function updateCheckPortLabel(proj) {
  const btnCheckPort = document.getElementById('btnCheckPort');
  if (!btnCheckPort) return;
  btnCheckPort.style.display = proj.port ? '' : 'none';
  if (proj.port) btnCheckPort.textContent = 'Check Port :' + proj.port;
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
  renderCurrentProjectsView();
  await refreshGroupSuggestions();
}

async function refreshGroupSuggestions() {
  const groups = await window.api.listGroups();
  const datalist = document.getElementById('groupSuggestions');
  if (!datalist) return;
  datalist.innerHTML = groups.map((g) => '<option value="' + escapeHtml(g) + '"></option>').join('');
}

// ==== FOLDER PATH -> PORT / SCRIPT SUGGESTIONS (shared by add-form and edit modal) ====

async function renderPortSuggestions(folder, suggestBox, portInput) {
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
      portInput.value = c.port;
    });
    suggestBox.appendChild(chip);
  });
}

async function renderScriptSuggestions(folder, suggestBox, commandInput) {
  const scripts = await window.api.detectScripts(folder);
  if (!scripts || scripts.length === 0) {
    suggestBox.innerHTML = '';
    return;
  }
  suggestBox.innerHTML = '';
  const label = document.createElement('span');
  label.className = 'hint';
  label.textContent = 'package.json scripts:';
  suggestBox.appendChild(label);
  scripts.forEach((s) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = s.name;
    chip.title = s.command;
    chip.addEventListener('click', () => {
      commandInput.value = s.command;
    });
    suggestBox.appendChild(chip);
  });
}

async function runFolderDetection(folder, portSuggestBox, portInput, scriptSuggestBox, commandInput) {
  await Promise.all([
    renderPortSuggestions(folder, portSuggestBox, portInput),
    renderScriptSuggestions(folder, scriptSuggestBox, commandInput),
  ]);
}

// ==== ADD PROJECT FORM ====

document.getElementById('btnBrowse').addEventListener('click', async () => {
  const folder = await window.api.pickFolder();
  if (!folder) return;
  document.getElementById('inPath').value = folder;
  await runFolderDetection(
    folder,
    document.getElementById('portSuggest'),
    document.getElementById('inPort'),
    document.getElementById('scriptSuggest'),
    document.getElementById('inCommand')
  );
});

document.getElementById('inPath').addEventListener('blur', async (e) => {
  const folder = e.target.value.trim();
  if (!folder) return;
  await runFolderDetection(
    folder,
    document.getElementById('portSuggest'),
    document.getElementById('inPort'),
    document.getElementById('scriptSuggest'),
    document.getElementById('inCommand')
  );
});

document.getElementById('btnAdd').addEventListener('click', async () => {
  const name = document.getElementById('inName').value.trim();
  const folderPath = document.getElementById('inPath').value.trim();
  const commandLine = document.getElementById('inCommand').value.trim();
  const port = document.getElementById('inPort').value.trim();
  const group = document.getElementById('inGroup').value.trim();

  if (!folderPath || !commandLine) {
    await showAlert('Folder Path and Command are required.');
    return;
  }

  await window.api.addProject({ name: name || folderPath, folderPath, commandLine, port, group });
  document.getElementById('inName').value = '';
  document.getElementById('inPath').value = '';
  document.getElementById('inCommand').value = '';
  document.getElementById('inPort').value = '';
  document.getElementById('inGroup').value = '';
  document.getElementById('portSuggest').innerHTML = '';
  document.getElementById('scriptSuggest').innerHTML = '';
  await refreshProjects();
});

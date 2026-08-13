// "Laragon" view: service status grid, start/reload actions, and the
// auto-detected error/access log viewer.

let laragonPanelActive = false;
let laragonStatusTimer = null;
let laragonLogTimer = null;
let laragonAutoRefresh = true;
let selectedLogFile = null;
let laragonLogLines = [];
let laragonLogOffset = null;

const LARAGON_STATUS_POLL_MS = 5000;
const LARAGON_LOG_POLL_MS = 2000;

const laragonSearch = createLogSearchController(() => laragonLogLines);

function stopAllTimers() {
  if (laragonStatusTimer) { clearInterval(laragonStatusTimer); laragonStatusTimer = null; }
  if (laragonLogTimer) { clearInterval(laragonLogTimer); laragonLogTimer = null; }
}

document.getElementById('laragonCard').addEventListener('click', () => openLaragonPanel());

async function openLaragonPanel() {
  stopAllTimers();
  activeId = null;
  laragonPanelActive = true;
  portMonitorPanelActive = false;
  document.getElementById('laragonCard').classList.add('active');
  document.getElementById('portMonitorCard').classList.remove('active');
  renderProjectList();

  const tpl = document.getElementById('laragonTemplate').content.cloneNode(true);
  mainContent.innerHTML = '';
  mainContent.appendChild(tpl);

  const cfg = await window.api.laragonGetConfig();
  document.getElementById('laragonPathInput').value = cfg.laragonPath || '';

  document.getElementById('btnLaragonBrowse').addEventListener('click', async () => {
    const picked = await window.api.laragonPickExe();
    if (picked) document.getElementById('laragonPathInput').value = picked;
  });

  document.getElementById('btnLaragonSavePath').addEventListener('click', async () => {
    const val = document.getElementById('laragonPathInput').value.trim();
    await window.api.laragonSaveConfig({ laragonPath: val });
    await showAlert('Laragon path saved.');
  });

  document.getElementById('btnStartAll').addEventListener('click', async () => {
    const res = await window.api.laragonOpen();
    if (!res.ok) {
      await showAlert('Failed to start: ' + res.error);
      return;
    }
    setTimeout(refreshLaragonStatus, 2500);
  });

  const setupNote = document.getElementById('setupNote');
  if (localStorage.getItem('laragonNoteDismissed') === 'true') {
    setupNote.classList.add('hidden');
  }
  document.getElementById('btnDismissNote').addEventListener('click', () => {
    setupNote.classList.add('hidden');
    localStorage.setItem('laragonNoteDismissed', 'true');
  });

  document.getElementById('btnReloadNginx').addEventListener('click', async () => {
    const res = await window.api.laragonReload('nginx');
    await showAlert(res.ok ? 'Nginx reloaded successfully.' : 'Failed to reload Nginx: ' + res.error);
  });

  document.getElementById('btnReloadApache').addEventListener('click', async () => {
    const res = await window.api.laragonReload('apache');
    await showAlert(res.ok ? 'Apache reloaded successfully.' : 'Failed to reload Apache: ' + res.error);
  });

  document.getElementById('btnRefreshStatus').addEventListener('click', () => refreshLaragonStatus());

  document.getElementById('btnFindLogs').addEventListener('click', () => findLaragonLogs());

  const btnToggleAuto = document.getElementById('btnToggleAutoRefresh');
  btnToggleAuto.addEventListener('click', () => {
    laragonAutoRefresh = !laragonAutoRefresh;
    btnToggleAuto.textContent = laragonAutoRefresh ? '⏸ Pause Auto-refresh' : '▶ Resume Auto-refresh';
  });

  document.getElementById('btnLaragonCopy').addEventListener('click', () => {
    navigator.clipboard.writeText(laragonLogLines.join('\n'));
  });

  const laragonLogsBox = document.getElementById('laragonLogsBox');
  const laragonSearchInput = document.getElementById('laragonSearchInput');
  const laragonSearchCount = document.getElementById('laragonSearchCount');

  document.getElementById('btnLaragonClear').addEventListener('click', () => {
    laragonLogLines = [];
    laragonSearchInput.value = '';
    laragonSearch.reset();
    laragonSearchCount.textContent = '';
    laragonSearch.render(laragonLogsBox, '');
  });

  laragonSearchInput.addEventListener('input', () => laragonSearch.search(laragonSearchInput.value, laragonLogsBox, laragonSearchCount));
  document.getElementById('btnLaragonNext').addEventListener('click', () => laragonSearch.jump(1, laragonLogsBox, laragonSearchCount, laragonSearchInput.value));
  document.getElementById('btnLaragonPrev').addEventListener('click', () => laragonSearch.jump(-1, laragonLogsBox, laragonSearchCount, laragonSearchInput.value));

  refreshLaragonStatus();
  laragonStatusTimer = setInterval(refreshLaragonStatus, LARAGON_STATUS_POLL_MS);
}

async function refreshLaragonStatus() {
  const grid = document.getElementById('laragonStatusGrid');
  if (!grid) return;
  const statuses = await window.api.laragonStatus();
  grid.innerHTML = statuses
    .map(
      (s) =>
        '<div class="status-badge">' +
        '<span class="status-dot ' + (s.running ? 'running' : '') + '" style="margin-right:8px;"></span>' +
        s.label +
        '</div>'
    )
    .join('');

  const anyRunning = statuses.some((s) => s.running);
  const summaryDot = document.getElementById('laragonSummaryDot');
  if (summaryDot) summaryDot.className = 'status-dot' + (anyRunning ? ' running' : '');
}

async function findLaragonLogs() {
  const listEl = document.getElementById('logFileList');
  listEl.innerHTML = '<div class="log-file-item">Scanning Laragon folder...</div>';
  const files = await window.api.laragonFindLogs();
  if (!files || files.length === 0) {
    listEl.innerHTML = '<div class="log-file-item">No log files found. Make sure the Laragon path is correct.</div>';
    return;
  }
  listEl.innerHTML = '';
  files.forEach((f) => {
    const item = document.createElement('div');
    item.className = 'log-file-item' + (f === selectedLogFile ? ' active' : '');
    item.textContent = f;
    item.addEventListener('click', () => selectLogFile(f));
    listEl.appendChild(item);
  });
}

async function selectLogFile(filePath) {
  selectedLogFile = filePath;
  laragonLogOffset = null;
  laragonLogLines = [];
  document.querySelectorAll('.log-file-item').forEach((el) => {
    el.classList.toggle('active', el.textContent === filePath);
  });
  await tailSelectedLog();
  if (laragonLogTimer) clearInterval(laragonLogTimer);
  laragonLogTimer = setInterval(() => {
    if (laragonAutoRefresh) tailSelectedLog();
  }, LARAGON_LOG_POLL_MS);
}

async function tailSelectedLog() {
  if (!selectedLogFile) return;
  const result = await window.api.laragonTailLog(selectedLogFile, laragonLogOffset);
  const newLines = result.lines || [];
  laragonLogOffset = result.size;

  if (newLines.length === 0) return;

  laragonLogLines = laragonLogLines.concat(newLines);
  if (laragonLogLines.length > MAX_LOG_LINES) {
    laragonLogLines = laragonLogLines.slice(-MAX_LOG_LINES);
  }

  const laragonSearchInput = document.getElementById('laragonSearchInput');
  const term = laragonSearchInput ? laragonSearchInput.value : '';
  const laragonLogsBox = document.getElementById('laragonLogsBox');
  if (term) {
    laragonSearch.search(term, laragonLogsBox, document.getElementById('laragonSearchCount'));
  } else if (laragonLogsBox) {
    newLines.forEach((line) => {
      laragonLogsBox.appendChild(document.createTextNode(line + '\n'));
    });
    laragonLogsBox.scrollTop = laragonLogsBox.scrollHeight;
  }
}

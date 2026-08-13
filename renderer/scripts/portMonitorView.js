// "Port Monitor" view: every TCP port currently LISTENING on the machine.

let portMonitorPanelActive = false;
let allPorts = [];
let portMonitorScanned = false;

document.getElementById('portMonitorCard').addEventListener('click', () => openPortMonitorPanel());

async function openPortMonitorPanel() {
  stopAllTimers();
  activeId = null;
  laragonPanelActive = false;
  portMonitorPanelActive = true;
  document.getElementById('laragonCard').classList.remove('active');
  document.getElementById('portMonitorCard').classList.add('active');
  renderProjectList();

  const tpl = document.getElementById('portMonitorTemplate').content.cloneNode(true);
  mainContent.innerHTML = '';
  mainContent.appendChild(tpl);

  document.getElementById('btnRefreshPorts').addEventListener('click', () => refreshPortMonitor());
  const searchInput = document.getElementById('portMonitorSearch');
  searchInput.addEventListener('input', () => renderPortMonitorList(searchInput.value));

  renderPortMonitorList('');
}

async function refreshPortMonitor() {
  const listEl = document.getElementById('portMonitorList');
  if (!listEl) return;
  listEl.innerHTML = '<div class="port-row">Scanning...</div>';
  allPorts = await window.api.listAllPorts();
  portMonitorScanned = true;
  const searchInput = document.getElementById('portMonitorSearch');
  renderPortMonitorList(searchInput ? searchInput.value : '');
}

function renderPortMonitorList(filterTerm) {
  const listEl = document.getElementById('portMonitorList');
  const countEl = document.getElementById('portMonitorCount');
  if (!listEl) return;

  if (!portMonitorScanned) {
    if (countEl) countEl.textContent = '';
    listEl.innerHTML = '<div class="port-row">Click "Refresh" to scan ports currently in use.</div>';
    return;
  }

  let items = allPorts;
  if (filterTerm) {
    const term = filterTerm.toLowerCase();
    items = allPorts.filter((p) =>
      String(p.port).includes(term) ||
      String(p.pid).includes(term) ||
      (p.processName || '').toLowerCase().includes(term)
    );
  }

  if (countEl) countEl.textContent = items.length + ' port' + (items.length === 1 ? '' : 's');

  if (items.length === 0) {
    listEl.innerHTML = '<div class="port-row">No matching ports found.</div>';
    return;
  }

  listEl.innerHTML = items.map((p) =>
    '<div class="port-row">' +
      '<span class="port-num">:' + escapeHtml(String(p.port)) + '</span>' +
      '<span class="proc-name" title="' + escapeHtml(p.processName || 'Unknown') + '">' + escapeHtml(p.processName || 'Unknown') + '</span>' +
      '<span class="pid-tag">PID ' + escapeHtml(String(p.pid)) + '</span>' +
      '<button data-kill-pid="' + escapeHtml(String(p.pid)) + '">Kill</button>' +
    '</div>'
  ).join('');

  listEl.querySelectorAll('[data-kill-pid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = btn.getAttribute('data-kill-pid');
      btn.disabled = true;
      btn.textContent = 'Killing...';
      const res = await window.api.killPort(pid);
      if (res.ok) {
        await refreshPortMonitor();
      } else {
        btn.textContent = 'Failed';
      }
    });
  });
}

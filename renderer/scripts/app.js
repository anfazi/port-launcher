// Composition root: global keyboard shortcuts and the main-process event
// listeners (log lines, log-clear, run status) that feed the Project view.

const PORT_INDICATOR_POLL_MS = 5000;

// Only one of these search boxes exists in the DOM at a time - whichever
// view is currently showing in #mainContent - so the first match is always
// the right one to focus.
const SEARCH_INPUT_IDS = ['searchInput', 'projectSearchInput', 'laragonSearchInput', 'portMonitorSearch'];

function findVisibleSearchInput() {
  for (const id of SEARCH_INPUT_IDS) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  return null;
}

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    const el = findVisibleSearchInput();
    if (el) el.focus();
  }
  if (e.key === 'Enter' && document.activeElement) {
    if (document.activeElement.id === 'searchInput') {
      const logsBox = document.getElementById('logsBox');
      const searchCount = document.getElementById('searchCount');
      projectSearch.jump(e.shiftKey ? -1 : 1, logsBox, searchCount, document.activeElement.value);
    } else if (document.activeElement.id === 'laragonSearchInput') {
      const laragonLogsBox = document.getElementById('laragonLogsBox');
      const laragonSearchCount = document.getElementById('laragonSearchCount');
      laragonSearch.jump(e.shiftKey ? -1 : 1, laragonLogsBox, laragonSearchCount, document.activeElement.value);
    }
  }
});

window.api.onLog(({ id, line }) => {
  if (!logsCache[id]) logsCache[id] = [];
  logsCache[id].push(line);
  // Keep the cache bounded so long dev sessions don't grow it forever and lag.
  if (logsCache[id].length > MAX_LOG_LINES) {
    logsCache[id].splice(0, logsCache[id].length - MAX_LOG_LINES);
  }
  if (id !== activeId) return;

  const searchInput = document.getElementById('searchInput');
  const term = searchInput ? searchInput.value : '';
  if (term) {
    // While searching, keep rebuilding so highlighting stays accurate.
    projectSearch.search(term, document.getElementById('logsBox'), document.getElementById('searchCount'));
  } else {
    // Coalesce DOM updates to one render per frame, even when many lines
    // arrive at once (e.g. during watch-mode reload).
    scheduleLiveLogRender();
  }
});

// Main process wipes a project's logs when it detects a hot-reload; mirror that
// in the renderer so the accumulated view doesn't keep the old (heavy) content.
window.api.onLogClear(({ id }) => {
  logsCache[id] = [];
  if (id !== activeId) return;
  const logsBox = document.getElementById('logsBox');
  if (logsBox) logsBox.textContent = '';
  const searchInput = document.getElementById('searchInput');
  if (searchInput && searchInput.value) {
    projectSearch.search(searchInput.value, logsBox, document.getElementById('searchCount'));
  }
});

window.api.onStatus(({ id, running }) => {
  const proj = projects.find((p) => p.id === id);
  if (proj) proj.running = running;
  renderCurrentProjectsView();
});

// Sent by the main process while a just-started project's port is still
// being detected/confirmed (see src/lib/portDetector.js). 'up' means either
// confirmed or given up waiting - refresh so any auto-detected port shows.
window.api.onProjectProgress(({ id, phase }) => {
  if (phase === 'starting') {
    startingIds.add(id);
    renderCurrentProjectsView();
  } else {
    startingIds.delete(id);
    refreshProjects();
  }
});

refreshProjects().then(() => {
  openProjectOverview();
  pollProjectPorts();
});
setInterval(pollProjectPorts, PORT_INDICATOR_POLL_MS);

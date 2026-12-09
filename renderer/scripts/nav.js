// Top-level navigation: Project / Port Monitor / Laragon. "Project" is the
// default view on launch (wired in app.js).

function setActiveNav(view) {
  document.getElementById('navProject').classList.toggle('active', view === 'projects');
  document.getElementById('navPortMonitor').classList.toggle('active', view === 'portMonitor');
  document.getElementById('navLaragon').classList.toggle('active', view === 'laragon');
}

document.getElementById('navProject').addEventListener('click', () => openProjectOverview());
document.getElementById('navPortMonitor').addEventListener('click', () => openPortMonitorPanel());
document.getElementById('navLaragon').addEventListener('click', () => openLaragonPanel());

// Laragon is Windows-only; hide its tab everywhere else.
if (window.api.platform !== 'win32') {
  document.getElementById('navLaragon').style.display = 'none';
}

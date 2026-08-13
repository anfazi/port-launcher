// Small shared helpers used by every view: HTML/regex escaping, the custom
// modal (replaces native confirm/alert/prompt, which can freeze clicks in
// Electron), and dark/light theme handling.

// Escapes text for safe use in both HTML content and "quoted" attribute
// values (e.g. title="...", data-group="...") - group/project names are
// free text from the Add/Edit form and can contain quotes.
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function showConfirm(message) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('modalOverlay');
    const msgEl = document.getElementById('modalMsg');
    const actionsEl = document.getElementById('modalActions');
    msgEl.textContent = message;
    actionsEl.innerHTML =
      '<button class="btn-cancel" id="modalCancel">Cancel</button>' +
      '<button class="btn-confirm" id="modalConfirm">Delete</button>';
    overlay.classList.add('show');

    function cleanup(result) {
      overlay.classList.remove('show');
      resolve(result);
    }
    document.getElementById('modalCancel').onclick = () => cleanup(false);
    document.getElementById('modalConfirm').onclick = () => cleanup(true);
  });
}

function showAlert(message) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('modalOverlay');
    const msgEl = document.getElementById('modalMsg');
    const actionsEl = document.getElementById('modalActions');
    msgEl.textContent = message;
    actionsEl.innerHTML = '<button class="btn-ok" id="modalOk">OK</button>';
    overlay.classList.add('show');

    document.getElementById('modalOk').onclick = () => {
      overlay.classList.remove('show');
      resolve();
    };
  });
}

// ==== DARK / LIGHT MODE ====
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('btnThemeToggle');
  if (btn) btn.innerHTML = theme === 'light' ? ICONS.sun : ICONS.moon;
  localStorage.setItem('theme', theme);
}

(function initTheme() {
  const saved = localStorage.getItem('theme') || 'dark';
  applyTheme(saved);
})();

document.getElementById('btnThemeToggle').addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

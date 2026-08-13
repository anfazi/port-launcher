// Small shared helpers used by every view: HTML/regex escaping, the custom
// modal (replaces native confirm/alert/prompt, which can freeze clicks in
// Electron), and dark/light theme handling.

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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

function showPrompt(message, placeholder) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('modalOverlay');
    const msgEl = document.getElementById('modalMsg');
    const actionsEl = document.getElementById('modalActions');
    msgEl.innerHTML = '';
    const msgText = document.createElement('div');
    msgText.textContent = message;
    msgText.style.marginBottom = '10px';
    const input = document.createElement('input');
    input.placeholder = placeholder || '';
    input.style.cssText = 'width:100%;background:#0a0c10;border:1px solid var(--border);color:var(--text);border-radius:6px;padding:8px 10px;font-size:12.5px;outline:none;box-sizing:border-box;';
    msgEl.appendChild(msgText);
    msgEl.appendChild(input);

    actionsEl.innerHTML =
      '<button class="btn-cancel" id="modalCancel">Cancel</button>' +
      '<button class="btn-ok" id="modalOk">Save</button>';
    overlay.classList.add('show');
    setTimeout(() => input.focus(), 50);

    function cleanup(value) {
      overlay.classList.remove('show');
      resolve(value);
    }
    document.getElementById('modalCancel').onclick = () => cleanup(null);
    document.getElementById('modalOk').onclick = () => cleanup(input.value.trim() || null);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') cleanup(input.value.trim() || null);
      if (e.key === 'Escape') cleanup(null);
    });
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

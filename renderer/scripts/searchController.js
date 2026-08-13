// Highlight-and-search behavior shared by the project log panel and the
// Laragon log panel. Both used to keep their own copy of the same
// matches/matchIndex/render/jump logic; this factory is the single
// implementation, parameterized only by "how do I get the current lines".
function createLogSearchController(getLines) {
  let matches = [];
  let matchIndex = -1;

  function render(boxEl, term) {
    const text = getLines().join('\n');

    if (!term) {
      boxEl.textContent = text;
      return;
    }

    const escaped = escapeHtml(text);
    let idx = 0;
    const pattern = escapeRegex(escapeHtml(term));
    boxEl.innerHTML = escaped.replace(new RegExp(pattern, 'gi'), (m) => {
      const cls = idx === matchIndex ? 'current' : '';
      idx++;
      return '<mark class="' + cls + '">' + m + '</mark>';
    });
  }

  function scrollToCurrent(boxEl) {
    const current = boxEl.querySelector('mark.current');
    if (current) current.scrollIntoView({ block: 'center' });
  }

  function search(term, boxEl, countEl) {
    if (!term) {
      matches = [];
      matchIndex = -1;
      if (countEl) countEl.textContent = '';
      render(boxEl, '');
      return;
    }
    const text = getLines().join('\n');
    matches = [...text.matchAll(new RegExp(escapeRegex(term), 'gi'))];
    matchIndex = matches.length > 0 ? 0 : -1;
    if (countEl) countEl.textContent = matches.length > 0 ? (matchIndex + 1) + '/' + matches.length : '0/0';
    render(boxEl, term);
    scrollToCurrent(boxEl);
  }

  function jump(dir, boxEl, countEl, term) {
    if (matches.length === 0) return;
    matchIndex = (matchIndex + dir + matches.length) % matches.length;
    if (countEl) countEl.textContent = (matchIndex + 1) + '/' + matches.length;
    render(boxEl, term);
    scrollToCurrent(boxEl);
  }

  function reset() {
    matches = [];
    matchIndex = -1;
  }

  return { search, jump, render, reset };
}

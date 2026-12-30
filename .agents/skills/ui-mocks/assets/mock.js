// Starter script for static HTML mocks, from VehpuS/skills ui-mocks (adapted from the singer jam app's mocks).
// Mock-only helper: adds Theme (Auto / Light / Dark) and Orientation
// (Portrait / Landscape) switches to the note bar. Not production code.
{
  const root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem('mock.' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('mock.' + k, v); } catch (e) {} }
  };
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  let theme = store.get('theme') || 'auto';
  let orient = store.get('orient') || 'portrait';
  // Allow ?theme=dark&orient=landscape for screenshots and links.
  const q = new URLSearchParams(location.search);
  if (q.get('theme')) theme = q.get('theme');
  if (q.get('orient')) orient = q.get('orient');
  const hasDevices = document.querySelector('.phone');

  function applyTheme() {
    const t = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme;
    root.dataset.theme = t;
  }
  function applyOrient() {
    document.querySelectorAll('.phone').forEach(p => p.classList.toggle('landscape', orient === 'landscape'));
  }
  function group(label, key, options, current, onPick) {
    const wrap = document.createElement('span');
    const b = document.createElement('b'); b.textContent = label;
    const box = document.createDocumentFragment(); box.append(b, wrap);
    options.forEach(([val, text]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = text; btn.setAttribute('aria-pressed', String(val === current));
      btn.addEventListener('click', () => {
        wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true'); store.set(key, val); onPick(val); fit();
      });
      wrap.append(btn);
    });
    return box;
  }
  let hint = null;
  const note = document.querySelector('.mock-note');
  if (note) {
    const sw = document.createElement('div'); sw.className = 'mock-switch';
    const t = document.createElement('div'); t.className = 'row';
    t.append(group('Theme', 'theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], theme, v => { theme = v; applyTheme(); }));
    sw.append(t);
    if (hasDevices) {
      const opts = [['portrait', 'Portrait'], ['landscape', 'Landscape']];
      if (orient !== 'landscape') orient = 'portrait';
      const o = document.createElement('div'); o.className = 'row';
      o.append(group('Phone', 'orient', opts, orient, v => { orient = v; applyOrient(); }));
      sw.append(o);
    }
    note.append(sw);
    hint = document.createElement('div'); hint.className = 'mock-hint'; hint.hidden = true; note.append(hint);
  }
  // Fit each device frame to the viewing window without cropping it.
  function fit() {
    let minZoom = 1;
    document.querySelectorAll('.stage').forEach(stage => {
      const cs = getComputedStyle(stage);
      const avail = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      stage.querySelectorAll(':scope > .phone, :scope > .desktop').forEach(el => {
        el.style.zoom = '';
        const w = el.offsetWidth;
        el.style.zoom = w > avail ? String(Math.max(0.2, avail / w)) : '';
        minZoom = Math.min(minZoom, w > avail ? avail / w : 1);
      });
    });
    if (hint) hint.hidden = minZoom > 0.8;
    if (hint) hint.textContent = 'Scaled to ' + Math.round(minZoom * 100) + '% to fit this window. Pinch to zoom, or rotate your device.';
  }
  // Hide the fold marker on landscape phones whose content fits the first view.
  function markFold() {
    document.querySelectorAll('.phone.landscape').forEach(ph => {
      ph.classList.remove('fits');
      ph.style.zoom = '';
      ph.classList.toggle('fits', ph.offsetHeight <= 392);
    });
  }
  const _fit = fit; fit = function () { markFold(); _fit(); };
  const applyOrientAndFit = () => { applyOrient(); fit(); };
  applyTheme(); applyOrientAndFit();
  window.addEventListener("resize", fit);
  mq.addEventListener('change', () => { if (theme === 'auto') applyTheme(); });
}

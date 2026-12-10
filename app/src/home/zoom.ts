// @ts-nocheck
/* A product picture, full screen, to look at closely (opened from the clinical data sheet). The wheel or a
   pinch zooms, a drag moves it, a double tap switches between whole and 2.5 times, + and - do the same, and
   Escape, the close button or a tap on the dark around it closes it. Escape here does not also close the
   sheet underneath. */
export function zoomImage(src, alt) {
  let k = 1, x = 0, y = 0, drag = null, pinch = null; const pts = new Map();
  const box = document.createElement('div');
  box.className = 'pz'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', alt || 'Picture');
  const img = document.createElement('img'); img.src = src; img.alt = alt || ''; img.draggable = false;
  const bar = document.createElement('div'); bar.className = 'pz-bar';
  const out = document.createElement('button'); out.type = 'button'; out.textContent = '−'; out.setAttribute('aria-label', 'Zoom out');
  const pct = document.createElement('span'); pct.setAttribute('aria-live', 'polite');
  const inn = document.createElement('button'); inn.type = 'button'; inn.textContent = '+'; inn.setAttribute('aria-label', 'Zoom in');
  const close = document.createElement('button'); close.type = 'button'; close.className = 'pz-x'; close.textContent = '×'; close.setAttribute('aria-label', 'Close');
  bar.append(out, pct, inn); box.append(img, bar, close);
  const draw = () => { img.style.transform = `translate(-50%,-50%) scale(${k}) translate(${x}px,${y}px)`; pct.textContent = Math.round(k * 100) + '%'; out.disabled = k <= 1; box.classList.toggle('pz-in', k > 1); };
  const to = v => { k = Math.min(6, Math.max(1, v)); if (k === 1) { x = 0; y = 0; } draw(); };
  const prev = document.activeElement;
  function shut() { removeEventListener('keydown', key, true); box.remove(); if (prev && prev.focus) prev.focus(); }
  function key(e) {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); shut(); }
    else if (e.key === '+' || e.key === '=') to(k + 0.5); else if (e.key === '-') to(k - 0.5);
  }
  addEventListener('keydown', key, true);
  out.onclick = () => to(k - 0.5); inn.onclick = () => to(k + 0.5); close.onclick = shut;
  box.addEventListener('click', e => { if (e.target === box && k === 1) shut(); });
  box.addEventListener('wheel', e => { e.preventDefault(); to(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  box.addEventListener('dblclick', e => { if (e.target === box || e.target === img) to(k > 1 ? 1 : 2.5); });
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) pinch = { d: dist(), k }; else drag = { sx: e.clientX, sy: e.clientY, ox: x, oy: y };
  });
  box.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { to(pinch.k * dist() / pinch.d); return; }
    if (drag && k > 1) { x = drag.ox + (e.clientX - drag.sx) / k; y = drag.oy + (e.clientY - drag.sy) / k; draw(); }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  document.body.appendChild(box); draw(); close.focus();
}

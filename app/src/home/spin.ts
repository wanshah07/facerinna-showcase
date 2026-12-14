// @ts-nocheck
/* A product turned round by hand: the 360 view. It is made of real turntable photographs of the pack, one per
   step of a full turn, uploaded for that product in the portal (Main page > Full range series > the product >
   Turntable photos). Nothing here is drawn or guessed: a product with no such photographs has no 360 view.

   A drag (or a swipe) turns it, the arrow keys and the two buttons step it, and it turns once by itself when
   opened unless the visitor asked for less motion. Escape, the close button or a tap on the dark closes it,
   and Escape here does not also close the sheet underneath. */

const MIN = 8, MAX = 72;
/** The frames worth showing: addresses only, enough of them for a turn. */
export function spinFrames(v) {
  if (!Array.isArray(v)) return [];
  const ok = v.filter(u => typeof u === 'string' && u.length < 700 && /^(https:\/\/|\.{0,2}\/|[\w-]+[\w./-]*$)/.test(u) && !/^\s*(javascript|data|vbscript):/i.test(u)).slice(0, MAX);
  return ok.length >= MIN ? ok : [];
}

export function openSpin(frames, alt) {
  const n = frames.length; if (n < MIN) return;
  let i = 0, drag = null, auto = 0, loaded = 0;
  const box = document.createElement('div');
  box.className = 'pz sp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', (alt || 'Product') + ', 360 view');
  const img = document.createElement('img'); img.alt = alt || ''; img.draggable = false; img.src = frames[0];
  const bar = document.createElement('div'); bar.className = 'pz-bar';
  const left = document.createElement('button'); left.type = 'button'; left.textContent = '‹'; left.setAttribute('aria-label', 'Turn left');
  const say = document.createElement('span'); say.className = 'sp-say'; say.setAttribute('aria-live', 'polite');
  const right = document.createElement('button'); right.type = 'button'; right.textContent = '›'; right.setAttribute('aria-label', 'Turn right');
  const close = document.createElement('button'); close.type = 'button'; close.className = 'pz-x'; close.textContent = '×'; close.setAttribute('aria-label', 'Close');
  bar.append(left, say, right); box.append(img, bar, close);
  const still = () => { if (auto) { clearInterval(auto); auto = 0; } };
  const show = k => { i = ((k % n) + n) % n; img.src = frames[i]; box.dataset.frame = String(i); };
  const label = () => { say.textContent = loaded < n ? 'Loading ' + Math.round(loaded / n * 100) + '%' : 'Drag to turn'; };
  /* every frame is fetched before it turns, so a drag never shows a blank */
  const keep = frames.map(u => { const im = new Image(); im.onload = im.onerror = () => { loaded++; label(); if (loaded === n) ready(); }; im.src = u; return im; });
  function ready() {
    box.classList.add('sp-ready'); box.__frames = keep;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let todo = n; auto = setInterval(() => { show(i + 1); if (--todo <= 0) still(); }, Math.max(40, Math.round(2400 / n)));
  }
  const prev = document.activeElement;
  function shut() { still(); removeEventListener('keydown', key, true); box.remove(); if (prev && prev.focus) prev.focus(); }
  function key(e) {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); shut(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); still(); show(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); still(); show(i + 1); }
  }
  addEventListener('keydown', key, true);
  left.onclick = () => { still(); show(i - 1); }; right.onclick = () => { still(); show(i + 1); }; close.onclick = shut;
  box.addEventListener('click', e => { if (e.target === box && !box.__moved) shut(); box.__moved = false; });
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    still(); drag = { x: e.clientX, from: i }; box.__moved = false;
    try { box.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that cannot be held still turns it */ }
  });
  box.addEventListener('pointermove', e => {
    if (!drag) return;
    /* the width of the picture, dragged across, is one full turn */
    const w = Math.max(240, img.getBoundingClientRect().width); const steps = Math.round((e.clientX - drag.x) / (w / n));
    if (steps) box.__moved = true;
    show(drag.from - steps);
  });
  const up = () => { drag = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  document.body.appendChild(box); show(0); label(); close.focus();
}

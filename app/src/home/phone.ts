/* The main page on a phone: the same parts in the same order, short enough to scroll through. The long lists become rows to swipe, and
   what explains itself opens when it is pressed (css/5-phone.css). Nothing is taken off the page: what a phone does not draw is what is
   said twice, or says how to use something that is not there. A wider screen, and the slides (TV mode), are as they always were.

     The range and the hero products  one row of products with a button for each series; the heroes come first
     The clinical study               the figures, then a line for each test
     The gallery and the publications one row, the posters first
     Contact                          the message form opens when it is asked for; the footer does not repeat the address

   What is built here is on the page at every width and drawn on a phone only (.ph-only), so turning a tablet needs nothing rebuilt. */
import { site } from './site';
import { shadesOf } from './shades';

interface Product { name: string; cat?: string; active?: string; img: string; best?: boolean; shades?: unknown }
interface Hero { name: string; img: string; benefits?: string[] }
interface Series { key: string; desc?: string; accent?: string }
const w = window as unknown as { PRODUCTS?: Product[]; HEROES?: Hero[]; SERIES?: Series[]; openClin?: (name: string) => void; __pub?: { open: (i: number) => void } };
const $ = (id: string) => document.getElementById(id);
const words = (el: Element | null | undefined) => (el?.textContent ?? '').trim().replace(/\s+/g, ' ');
/** An element with a class, words set as text and what goes inside it. */
function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', ...inside: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; e.append(...inside); return e;
}
const gone = (el: Element | null) => !el || (el as HTMLElement).hidden;
export const onPhone = () => document.documentElement.classList.contains('ph') && !document.body.classList.contains('slides');

/* ── the products ── */
let pick: (key: string) => void = () => {};
function range() {
  const heroes = gone($('heroes')) ? [] : w.HEROES ?? [], sec = $('range'); const listed = !gone(sec) && !(site('range').hideShelf === true && site('range').hideGrid === true);
  const products = listed ? w.PRODUCTS ?? [] : []; const at = gone(sec) ? $('heroes') : sec; if (!at || gone(at) || (!heroes.length && !products.length)) return;
  const title = make('h2', 'ph-title'), chips = make('div', 'ph-chips ph-swipe'), row = make('ul', 'ph-cards ph-swipe');
  chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter by series');
  const series = (w.SERIES ?? []).filter(s => products.some(p => p.cat === s.key));
  /* each button: its words, the heading it puts above the row, and what the row then holds */
  const sets: { key: string; label: string; n?: number; accent?: string; title: () => string; list: { name: string; img: string; line: string; best?: boolean; shades?: number }[] }[] = [
    ...(heroes.length ? [{ key: 'heroes', label: words(document.querySelector('#heroes .eyebrow')) || 'Hero Products', title: () => words(document.querySelector('#heroes h2')), list: heroes.map(h => ({ name: h.name, img: h.img, line: h.benefits?.[0] ?? '' })) }] : []),
    ...(products.length ? [{ key: 'all', label: 'All series', n: products.length, title: () => words(document.querySelector('#range .sec-head h2')), list: products.map(line) }] : []),
    ...series.map(s => ({ key: s.key, label: s.key, n: products.filter(p => p.cat === s.key).length, accent: s.accent, title: () => s.desc || s.key, list: products.filter(p => p.cat === s.key).map(line) })),
  ];
  function line(p: Product) { return { name: p.name, img: p.img, line: p.active ?? '', best: p.best, shades: shadesOf(p).length }; }
  pick = key => {
    const s = sets.find(x => x.key === key) ?? sets[0]; title.textContent = s.title();
    chips.querySelectorAll('button').forEach(b => { const on = b.dataset.set === s.key; b.setAttribute('aria-pressed', String(on)); if (on) chips.scrollTo({ left: b.offsetLeft - 20, behavior: 'smooth' }); });
    row.replaceChildren(...s.list.map(p => {
      const img = make('img'); img.src = p.img; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
      const b = make('button', 'ph-card', '', make('span', 'ph-pic', '', img), make('b', '', p.name)); b.type = 'button'; if (p.line) b.append(make('small', '', p.line)); if (p.best) b.append(make('i', '', 'BEST-SELLER')); if (p.shades) b.append(make('i', 'ph-shades', `${p.shades} shades`));
      b.addEventListener('click', () => w.openClin?.(p.name)); return make('li', '', '', b);
    })); row.scrollLeft = 0;
  };
  for (const s of sets) { const b = make('button', 'ph-chip', s.label); b.type = 'button'; b.dataset.set = s.key; if (s.accent) { const d = make('i'); d.style.background = s.accent; b.prepend(d); } if (s.n) b.append(make('span', '', String(s.n))); b.addEventListener('click', () => pick(s.key)); chips.append(b); }
  const box = make('div', 'ph-only ph-range wrap', '', make('span', 'eyebrow', words(at.querySelector('.eyebrow'))), title); if (sets.length > 1) box.append(chips); box.append(row);
  at.append(box); at.classList.add('ph-host'); if (at === sec) $('heroes')?.classList.add('ph-merged'); pick(sets[0].key);
}

/* ── the tests: a line each, which opens ── */
const CHEVRON = '<svg class="ph-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';   // fixed drawings, no words in them
const HALVES = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/></svg>';
function tests() {
  document.querySelectorAll<HTMLElement>('#evidence .ev-grid > .card, #evidence .ev-card').forEach((el, i) => {
    const name = el.querySelector('h3,h4'); if (!name) return; el.classList.add('ph-fold'); const body = make('div', 'ph-in'); body.id = `ph-test-${i + 1}`; body.append(...el.childNodes);
    const b = make('button', '', '', make('span', '', words(name))); b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', body.id);
    b.insertAdjacentHTML('afterbegin', body.querySelector('.ic svg')?.outerHTML ?? HALVES); b.insertAdjacentHTML('beforeend', CHEVRON);
    b.addEventListener('click', () => b.setAttribute('aria-expanded', String(el.classList.toggle('open'))));
    el.append(make('h3', 'ph-only ph-h', '', b), body);
  });
}

/* ── the documents, with the study posters before them ── */
function documents() {
  const row = $('fanLayout'), pubs = $('publications'); if (gone($('gallery')) || !row?.children.length || gone(pubs)) return;
  const cards = [...document.querySelectorAll<HTMLElement>('#pubTrack .pubx-card')]; if (!cards.length || !w.__pub) return;
  row.prepend(...cards.map((c, i) => {
    const from = c.querySelector('img'), img = make('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; if (from?.srcset) { img.sizes = from.sizes; img.srcset = from.srcset; } img.src = from?.src ?? '';
    const b = make('button', 'ph-only ph-poster', '', make('span', '', '', img), make('b', '', c.getAttribute('aria-label') ?? '')); b.type = 'button'; b.addEventListener('click', () => w.__pub?.open(i)); return b;
  })); pubs!.classList.add('ph-merged');
}

/* ── contact: the form when it is asked for ── */
function message() {
  const form = $('ctForm'), side = document.querySelector('#contact .ct-side'); if (!form || !side) return;
  const b = make('button', 'ph-only btn btn-primary ph-write', 'Write a message'); b.type = 'button'; b.setAttribute('aria-controls', 'ctForm'); b.setAttribute('aria-expanded', 'false');
  b.addEventListener('click', () => { const on = form.classList.toggle('ph-open'); b.setAttribute('aria-expanded', String(on)); if (on) { form.classList.add('in'); $('ctName')?.focus({ preventScroll: true }); form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }); } }); side.append(b);
}

/* ── a link to a part that a phone shows inside another one ── */
const INSIDE: Record<string, string> = { '#heroes': 'range', '#publications': 'gallery' };
/** Where a link to this part has to land on a phone; null when the part stands where it always does. */
export function placeOf(hash: string): HTMLElement | null { return onPhone() && $(hash.slice(1))?.classList.contains('ph-merged') ? $(INSIDE[hash] ?? '') : null; }

export default function run() {
  for (const part of [range, tests, documents, message]) { try { part(); } catch (e) { console.warn('a part of the phone page did not start', e); } }
  const narrow = matchMedia('(max-width:640px)'); const set = () => { document.documentElement.classList.toggle('ph', narrow.matches); $('fanLayout')?.scrollTo(0, 0); }; set(); narrow.addEventListener('change', set);
  addEventListener('click', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; const a = (e.target as Element | null)?.closest?.('a[href^="#"]'); const hash = a?.getAttribute('href') ?? '', to = hash.length > 1 ? placeOf(hash) : null; if (!to) return;
    e.preventDefault(); if (hash === '#heroes') pick('heroes'); to.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' as ScrollBehavior : 'smooth', block: 'start' });
  }, true);
}

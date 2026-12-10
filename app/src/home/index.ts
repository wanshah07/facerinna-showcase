/* The main page of my.facerinna.com. Each module below was one inline <script> of the old index.html, and
   they run in the order the page had them. The build makes one classic script of the lot and writes it into
   the page where the first of them used to be (see vite.home.config.ts).

   One step comes first now: the sections an editor switched on in the portal are read (src/home/site.ts),
   so the page's own lists can be swapped for theirs before anything is drawn. With a fresh copy in the
   browser, or no database to ask, that step takes no time and everything runs exactly where it always did.
   Otherwise the rest waits for the database, at most a second and a half. */
import './home.css';
import { loadSite, applyText } from './site';

/* If the wait outlasted the page's own loading, a script that says "when the page has loaded, do X" would
   never be told. Until the modules below have run, such a request is answered straight away instead. */
function lateLoad(): () => void {
  if (document.readyState !== 'complete') return () => {};
  const own = window.addEventListener;
  window.addEventListener = function (this: Window, type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) {
    if (type === 'load' && fn) {
      setTimeout(() => { const e = new Event('load'); if (typeof fn === 'function') fn.call(window, e); else fn.handleEvent(e); }, 0);
      return;
    }
    return own.call(this, type, fn, opts);
  } as typeof window.addEventListener;
  return () => { window.addEventListener = own; };
}

const MODULES = [
  () => import('./publications'),
  () => import('./backdrop'),
  () => import('./main'),
  () => import('./orientation'),
  () => import('./service-worker'),
  () => import('./guide'),
  () => import('./booth'),
  () => import('./contact'),
  () => import('./events'),
  () => import('./islands'),
];

loadSite().then(async () => {
  const restore = lateLoad();
  try { applyText(); } catch (e) { console.warn('saved page words not applied', e); }
  for (const m of MODULES) {
    try { await m(); } catch (e) { console.error(e); }
  }
  restore();
});

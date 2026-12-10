/* The main page of my.facerinna.com. Each module below was one inline <script> of the old index.html, and
   they run in the order the page had them. The build makes one classic script of the lot and writes it into
   the page where the first of them used to be (see vite.home.config.ts).

   One step comes first now: the sections an editor switched on in the portal are read (src/home/site.ts),
   so the page's own lists can be swapped for theirs before anything is drawn. With a fresh copy in the
   browser, or no database to ask, that step takes no time and everything runs exactly where it always did.
   Otherwise the rest waits for the database, at most a second and a half. */
import './home.css';
import { loadSite, applyText } from './site';
/* Each module only defines its run(): a bundle runs every module's top level the moment it loads, so the
   work itself is in run(), called below in the page's order once the editable sections are in. */
import publications from './publications';
import backdrop from './backdrop';
import main from './main';
import orientation from './orientation';
import serviceWorker from './service-worker';
import guide from './guide';
import booth from './booth';
import contact from './contact';
import events from './events';
import islands from './islands';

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

const MODULES: (() => void)[] = [publications, backdrop, main, orientation, serviceWorker, guide, booth, contact, events, islands];

loadSite().then(() => {
  const restore = lateLoad();
  try { applyText(); } catch (e) { console.warn('saved page words not applied', e); }
  for (const m of MODULES) {
    try { m(); } catch (e) { console.error(e); }
  }
  restore();
});
